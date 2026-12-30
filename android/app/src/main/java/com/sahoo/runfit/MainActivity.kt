package com.sahoo.runfit

import android.Manifest
import android.app.Activity
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.OpenableColumns
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.WebViewAssetLoader
import androidx.documentfile.provider.DocumentFile
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

class MainActivity : Activity() {
    private lateinit var web: WebView
    private var pendingGeolocationOrigin: String? = null
    private var pendingGeolocationCallback: android.webkit.GeolocationPermissions.Callback? = null
    private val prefs by lazy { getSharedPreferences("runfit_native", Context.MODE_PRIVATE) }
    private val locationReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            val lat = intent?.getDoubleExtra("lat", Double.NaN) ?: Double.NaN
            val lng = intent?.getDoubleExtra("lng", Double.NaN) ?: Double.NaN
            val accuracy = intent?.getFloatExtra("accuracy", Float.POSITIVE_INFINITY) ?: Float.POSITIVE_INFINITY
            if (lat.isFinite() && lng.isFinite()) {
                val js = "window.dispatchEvent(new CustomEvent('runfit-native-location',{detail:{lat:$lat,lng:$lng,accuracy:$accuracy,timestamp:Date.now()}}));"
                runOnUiThread { web.evaluateJavascript(js, null) }
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        web = WebView(this)
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.settings.setGeolocationEnabled(true)
        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView,
                request: android.webkit.WebResourceRequest
            ): android.webkit.WebResourceResponse? {
                return assetLoader.shouldInterceptRequest(request.url)
                    ?: super.shouldInterceptRequest(view, request)
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onGeolocationPermissionsShowPrompt(origin: String, callback: android.webkit.GeolocationPermissions.Callback) {
                val fine = checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                val coarse = checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
                if (fine || coarse) {
                    callback.invoke(origin, true, false)
                } else {
                    pendingGeolocationOrigin = origin
                    pendingGeolocationCallback = callback
                    runOnUiThread {
                        requestPermissions(
                            arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION),
                            REQUEST_LOCATION
                        )
                    }
                }
            }
        }
        web.addJavascriptInterface(NativeBridge(), "RunFitNative")
        setContentView(web)
        val filter = IntentFilter(RunFitLocationService.ACTION_LOCATION)
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(locationReceiver, filter, RECEIVER_NOT_EXPORTED) else registerReceiver(locationReceiver, filter)
        web.loadUrl("https://appassets.androidplatform.net/assets/www/index.html")
    }

    override fun onDestroy() {
        try { unregisterReceiver(locationReceiver) } catch (_: Exception) {}
        web.removeJavascriptInterface("RunFitNative")
        web.destroy()
        super.onDestroy()
    }

    private fun selectedTree(): DocumentFile? {
        val raw = prefs.getString("tree_uri", null) ?: return null
        return try { DocumentFile.fromTreeUri(this, Uri.parse(raw)) } catch (_: Exception) { null }
    }

    private fun runFitRoot(create: Boolean): DocumentFile? {
        val tree = selectedTree() ?: return null
        if (!tree.canRead() || !tree.canWrite()) return null
        val selectedIsRoot = prefs.getBoolean("selected_is_runfit", false)
        val root = if (selectedIsRoot) tree else {
            tree.findFile("RunFit") ?: if (create) tree.createDirectory("RunFit") else null
        } ?: return null
        if (!root.isDirectory || !root.canRead() || !root.canWrite()) return null
        return root
    }

    private fun privateMusicRoot(create: Boolean): File? {
        val folder = File(filesDir, "RunFit/Music")
        if (create && !folder.exists() && !folder.mkdirs()) return null
        return folder.takeIf { it.isDirectory }
    }

    private fun ensureChild(parent: DocumentFile, name: String): DocumentFile? {
        val existing = parent.findFile(name)
        if (existing != null) return existing.takeIf { it.isDirectory }
        return parent.createDirectory(name)
    }

    private fun ensureRunFitFolders(): Boolean {
        val root = runFitRoot(true) ?: return false
        val backups = ensureChild(root, "Backups") ?: return false
        val music = ensureChild(root, "Music") ?: return false
        if (ensureChild(music, "Running") == null) return false
        if (ensureChild(music, "Workout") == null) return false
        if (ensureChild(music, "Playlists") == null) return false
        return backups.canWrite() && music.canWrite()
    }

    private fun readText(file: DocumentFile?): String? = try {
        if (file == null || !file.isFile) null
        else contentResolver.openInputStream(file.uri)?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }
    } catch (_: Exception) { null }

    private fun writeText(folder: DocumentFile, name: String, text: String): Boolean {
        return try {
            val file = folder.findFile(name) ?: folder.createFile("application/json", name) ?: return false
            contentResolver.openOutputStream(file.uri, "wt")?.bufferedWriter(Charsets.UTF_8)?.use { it.write(text) } ?: return false
            readText(file) == text
        } catch (_: Exception) { false }
    }

    private fun isValidBackup(text: String?): Boolean {
        if (text.isNullOrBlank()) return false
        return try { JSONObject(text).has("workouts") } catch (_: Exception) { false }
    }

    private fun saveBackupSafely(json: String): Boolean {
        if (!isValidBackup(json)) return false
        val root = runFitRoot(false) ?: return false
        val backups = root.findFile("Backups")?.takeIf { it.isDirectory } ?: return false
        return try {
            val pending = backups.findFile("runfit-backup.pending.json") ?: backups.createFile("application/json", "runfit-backup.pending.json") ?: return false
            contentResolver.openOutputStream(pending.uri, "wt")?.bufferedWriter(Charsets.UTF_8)?.use { it.write(json) } ?: return false
            if (readText(pending) != json) return false

            val current = backups.findFile("runfit-backup.json")
            if (current != null) {
                val oldText = readText(current) ?: return false
                if (!writeText(backups, "runfit-backup.previous.json", oldText)) return false
            }
            if (current != null && !current.delete()) return false
            if (!pending.renameTo("runfit-backup.json")) {
                val previous = backups.findFile("runfit-backup.previous.json")
                val restoreText = readText(previous)
                if (restoreText != null) writeText(backups, "runfit-backup.json", restoreText)
                return false
            }
            readText(backups.findFile("runfit-backup.json")) == json
        } catch (_: Exception) { false }
    }

    private fun loadBestBackup(): String {
        val root = runFitRoot(false) ?: return ""
        val backups = root.findFile("Backups") ?: return ""
        val current = readText(backups.findFile("runfit-backup.json"))
        if (isValidBackup(current)) return current ?: ""
        val previous = readText(backups.findFile("runfit-backup.previous.json"))
        return if (isValidBackup(previous)) previous ?: "" else ""
    }

    private inner class NativeBridge {
        @JavascriptInterface fun isAvailable(): Boolean = true
        @JavascriptInterface fun hasStorageFolder(): Boolean = try { ensureRunFitFolders() } catch (_: Exception) { false }
        @JavascriptInterface fun requestNotificationPermission(): Boolean {
            if (Build.VERSION.SDK_INT < 33) return true
            if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) return true
            runOnUiThread { requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), REQUEST_NOTIFICATIONS) }
            return false
        }
        @JavascriptInterface fun storageStatus(): String {
            val root = runFitRoot(false)
            return when {
                root == null -> "permission_required"
                ensureRunFitFolders() -> "ready"
                else -> "unavailable"
            }
        }
        @JavascriptInterface fun chooseStorageFolder() {
            runOnUiThread {
                val intent = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION)
                @Suppress("DEPRECATION")
                startActivityForResult(intent, REQUEST_FOLDER)
            }
        }
        @JavascriptInterface fun saveBackup(json: String): Boolean = saveBackupSafely(json)
        @JavascriptInterface fun loadBackup(): String = loadBestBackup()
        @JavascriptInterface fun createMusicFolder(name: String): Boolean {
            val safeName = name.trim().replace("/", "_").replace("\\", "_").replace(":", "_").take(64)
            if (safeName.isBlank()) return false
            val root = runFitRoot(true)
            if (root != null) {
                val music = root.findFile("Music") ?: root.createDirectory("Music") ?: return false
                val existing = music.findFile(safeName)
                return existing?.isDirectory ?: (music.createDirectory(safeName) != null)
            }
            val music = privateMusicRoot(true) ?: return false
            val folder = File(music, safeName)
            return folder.isDirectory || folder.mkdirs()
        }
        @JavascriptInterface fun saveMusicLibrary(json: String): Boolean {
            val root = runFitRoot(false)
            val music = root?.findFile("Music")
            if (music != null) return writeText(music, "library.json", json)
            val folder = privateMusicRoot(true) ?: return false
            return try { File(folder, "library.json").writeText(json, Charsets.UTF_8); File(folder, "library.json").readText(Charsets.UTF_8) == json } catch (_: Exception) { false }
        }
        @JavascriptInterface fun loadMusicLibrary(): String {
            val root = runFitRoot(false)
            val shared = readText(root?.findFile("Music")?.findFile("library.json"))
            if (!shared.isNullOrBlank()) return shared
            return try { privateMusicRoot(false)?.let { File(it, "library.json").takeIf { file -> file.isFile }?.readText(Charsets.UTF_8) } ?: "" } catch (_: Exception) { "" }
        }
        @JavascriptInterface fun playLocalQueue(queueJson: String, startIndex: Int) {
            val intent = Intent(this@MainActivity, RunFitMusicService::class.java)
                .setAction(RunFitMusicService.ACTION_PLAY_QUEUE)
                .putExtra(RunFitMusicService.EXTRA_QUEUE, queueJson)
                .putExtra(RunFitMusicService.EXTRA_INDEX, startIndex)
            if (Build.VERSION.SDK_INT >= 26) startForegroundService(intent) else startService(intent)
        }
        @JavascriptInterface fun startTracking(): Boolean {
            if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED &&
                checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
                runOnUiThread { requestPermissions(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION), REQUEST_LOCATION) }
                return false
            }
            val intent = Intent(this@MainActivity, RunFitLocationService::class.java).setAction(RunFitLocationService.ACTION_START)
            return try {
                if (Build.VERSION.SDK_INT >= 26) startForegroundService(intent) else startService(intent)
                true
            } catch (_: SecurityException) {
                false
            } catch (_: IllegalStateException) {
                false
            } catch (_: RuntimeException) {
                false
            }
        }
        @JavascriptInterface fun stopTracking() {
            stopService(Intent(this@MainActivity, RunFitLocationService::class.java))
        }
        @JavascriptInterface fun pickLocalMusic(category: String, folderName: String) {
            prefs.edit().putString("music_import_category", category).putString("music_import_folder", folderName).apply()
            runOnUiThread {
                val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "audio/*"
                    putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION)
                }
                @Suppress("DEPRECATION")
                startActivityForResult(intent, REQUEST_AUDIO)
            }
        }
        @JavascriptInterface fun playLocalMusic(uri: String) {
            val intent = Intent(this@MainActivity, RunFitMusicService::class.java).setAction(RunFitMusicService.ACTION_PLAY).putExtra(RunFitMusicService.EXTRA_URI, uri)
            if (Build.VERSION.SDK_INT >= 26) startForegroundService(intent) else startService(intent)
        }
        @JavascriptInterface fun pauseLocalMusic() {
            startService(Intent(this@MainActivity, RunFitMusicService::class.java).setAction(RunFitMusicService.ACTION_PAUSE))
        }
        @JavascriptInterface fun resumeLocalMusic() {
            startService(Intent(this@MainActivity, RunFitMusicService::class.java).setAction(RunFitMusicService.ACTION_RESUME))
        }
        @JavascriptInterface fun stopLocalMusic() {
            startService(Intent(this@MainActivity, RunFitMusicService::class.java).setAction(RunFitMusicService.ACTION_STOP))
        }
    }

    @Deprecated("Activity result callback")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == REQUEST_FOLDER && resultCode == RESULT_OK) {
            val uri = data?.data ?: return
            val flags = data.flags and (Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
            try { contentResolver.takePersistableUriPermission(uri, flags) } catch (_: Exception) {
                web.evaluateJavascript("window.dispatchEvent(new CustomEvent('runfit-storage-error',{detail:{message:'Android did not grant persistent folder access. Please select the folder again.'}}));", null)
                return
            }
            val selected = DocumentFile.fromTreeUri(this, uri)
            val isRoot = selected?.name.equals("RunFit", ignoreCase = true)
            prefs.edit().putString("tree_uri", uri.toString()).putBoolean("selected_is_runfit", isRoot).apply()
            val ready = ensureRunFitFolders()
            web.evaluateJavascript("window.dispatchEvent(new CustomEvent('runfit-storage-ready',{detail:{ready:$ready}}));", null)
            if (!ready) web.evaluateJavascript("window.dispatchEvent(new CustomEvent('runfit-storage-error',{detail:{message:'Could not create or access the RunFit folders. Check that the selected location is writable.'}}));", null)
        } else if (requestCode == REQUEST_AUDIO && resultCode == RESULT_OK) {
            val root = runFitRoot(true)
            val musicRoot = root?.findFile("Music")
            val category = prefs.getString("music_import_category", "running") ?: "running"
            val subfolder = prefs.getString("music_import_folder", null)?.trim()?.takeIf { it.isNotEmpty() }
                ?: if (category.equals("running", true)) "Running" else if (category.equals("workout", true)) "Workout" else "Playlists"
            val safeFolder = subfolder.replace("/", "_").replace("\\", "_").replace(":", "_").take(64)
            val sharedMusicDir = musicRoot?.findFile(safeFolder) ?: musicRoot?.createDirectory(safeFolder)
            val privateRoot = if (sharedMusicDir == null) privateMusicRoot(true) else null
            val privateDir = if (privateRoot != null) File(privateRoot, safeFolder).apply { if (!exists()) mkdirs() } else null
            if (sharedMusicDir == null && (privateDir == null || !privateDir.isDirectory)) {
                web.evaluateJavascript("window.dispatchEvent(new CustomEvent('runfit-music-error',{detail:{message:'Could not create the music folder on this device.'}}));", null)
                return
            }
            val selectedUris = mutableListOf<Uri>()
            data?.clipData?.let { clip -> for (i in 0 until clip.itemCount) selectedUris.add(clip.getItemAt(i).uri) }
                ?: data?.data?.let { selectedUris.add(it) }
            val imported = JSONArray()
            selectedUris.forEach { source ->
                try {
                    val displayName = queryDisplayName(source) ?: "audio_" + System.currentTimeMillis() + ".audio"
                    val mime = contentResolver.getType(source) ?: "audio/*"
                    val safeName = displayName.replace(Regex("[^A-Za-z0-9._ -]"), "_")
                    val uniqueName = if (sharedMusicDir != null) uniqueFileName(sharedMusicDir, safeName) else uniquePrivateFileName(privateDir!!, safeName)
                    val targetUri: Uri
                    val copiedBytes: Long
                    if (sharedMusicDir != null) {
                        val target = sharedMusicDir.createFile(mime, uniqueName) ?: return@forEach
                        copiedBytes = contentResolver.openInputStream(source)?.use { input ->
                            contentResolver.openOutputStream(target.uri, "w")?.use { output -> input.copyTo(output) }
                        } ?: 0L
                        if (copiedBytes <= 0L) { target.delete(); return@forEach }
                        targetUri = target.uri
                    } else {
                        val target = File(privateDir!!, uniqueName)
                        copiedBytes = contentResolver.openInputStream(source)?.use { input -> target.outputStream().use { output -> input.copyTo(output) } } ?: 0L
                        if (copiedBytes <= 0L) { target.delete(); return@forEach }
                        targetUri = Uri.fromFile(target)
                    }
                    imported.put(JSONObject().put("id", targetUri.toString()).put("uri", targetUri.toString()).put("name", uniqueName).put("title", uniqueName).put("type", "local"))
                } catch (_: Exception) {}
            }
            web.evaluateJavascript("window.dispatchEvent(new CustomEvent('runfit-audio-imported',{detail:{tracks:" + imported.toString() + "}}));", null)
        }
    }

    private fun uniquePrivateFileName(folder: File, requested: String): String {
        val dot = requested.lastIndexOf('.')
        val base = if (dot > 0) requested.substring(0, dot) else requested
        val ext = if (dot > 0) requested.substring(dot) else ""
        var candidate = requested
        var index = 1
        while (File(folder, candidate).exists()) candidate = base + " (" + index++ + ")" + ext
        return candidate
    }

    private fun uniqueFileName(folder: DocumentFile, requested: String): String {
        val dot = requested.lastIndexOf('.')
        val base = if (dot > 0) requested.substring(0, dot) else requested
        val ext = if (dot > 0) requested.substring(dot) else ""
        var candidate = requested
        var index = 1
        while (folder.findFile(candidate) != null) {
            candidate = base + " (" + index++ + ")" + ext
        }
        return candidate
    }

    private fun queryDisplayName(uri: Uri): String? {
        contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
            if (cursor.moveToFirst()) return cursor.getString(0)
        }
        return null
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == REQUEST_LOCATION) {
            val granted = checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
                checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
            pendingGeolocationOrigin?.let { origin ->
                pendingGeolocationCallback?.invoke(origin, granted, false)
            }
            pendingGeolocationOrigin = null
            pendingGeolocationCallback = null
            web.evaluateJavascript("window.dispatchEvent(new CustomEvent('runfit-location-permission',{detail:{granted:$granted}}));", null)
        }
        else if (requestCode == REQUEST_NOTIFICATIONS) {
            val granted = Build.VERSION.SDK_INT < 33 || checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
            web.evaluateJavascript("window.dispatchEvent(new CustomEvent('runfit-notification-permission',{detail:{granted:$granted}}));", null)
        }
    }

    companion object {
        private const val REQUEST_FOLDER = 401
        private const val REQUEST_LOCATION = 402
        private const val REQUEST_AUDIO = 403
        private const val REQUEST_NOTIFICATIONS = 404
    }
}

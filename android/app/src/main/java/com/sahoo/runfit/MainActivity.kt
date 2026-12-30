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
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.documentfile.provider.DocumentFile
import org.json.JSONArray
import org.json.JSONObject

class MainActivity : Activity() {
    private lateinit var web: WebView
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
        web.webViewClient = WebViewClient()
        web.webChromeClient = WebChromeClient()
        web.addJavascriptInterface(NativeBridge(), "RunFitNative")
        setContentView(web)
        val filter = IntentFilter(RunFitLocationService.ACTION_LOCATION)
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(locationReceiver, filter, RECEIVER_NOT_EXPORTED) else registerReceiver(locationReceiver, filter)
        web.loadUrl("file:///android_asset/www/index.html")
    }

    override fun onDestroy() {
        try { unregisterReceiver(locationReceiver) } catch (_: Exception) {}
        web.removeJavascriptInterface("RunFitNative")
        web.destroy()
        super.onDestroy()
    }

    private inner class NativeBridge {
        @JavascriptInterface fun isAvailable(): Boolean = true
        @JavascriptInterface fun hasStorageFolder(): Boolean = prefs.getString("tree_uri", null) != null
        @JavascriptInterface fun chooseStorageFolder() {
            runOnUiThread {
                val intent = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION)
                @Suppress("DEPRECATION")
                startActivityForResult(intent, REQUEST_FOLDER)
            }
        }
        @JavascriptInterface fun saveBackup(json: String): Boolean {
            val raw = prefs.getString("tree_uri", null) ?: return false
            return try {
                val folder = DocumentFile.fromTreeUri(this@MainActivity, Uri.parse(raw)) ?: return false
                val pending = folder.findFile("runfit-backup.pending.json") ?: folder.createFile("application/json", "runfit-backup.pending.json") ?: return false
                contentResolver.openOutputStream(pending.uri, "wt")?.bufferedWriter(Charsets.UTF_8)?.use { it.write(json) } ?: return false
                val verify = contentResolver.openInputStream(pending.uri)?.bufferedReader(Charsets.UTF_8)?.use { it.readText() } ?: return false
                if (verify != json) return false
                folder.findFile("runfit-backup.json")?.delete()
                pending.renameTo("runfit-backup.json")
            } catch (_: Exception) { false }
        }
        @JavascriptInterface fun loadBackup(): String {
            val raw = prefs.getString("tree_uri", null) ?: return ""
            return try {
                val folder = DocumentFile.fromTreeUri(this@MainActivity, Uri.parse(raw)) ?: return ""
                val file = folder.findFile("runfit-backup.json") ?: folder.findFile("runfit-backup.pending.json") ?: return ""
                contentResolver.openInputStream(file.uri)?.bufferedReader(Charsets.UTF_8)?.use { it.readText() } ?: ""
            } catch (_: Exception) { "" }
        }
        @JavascriptInterface fun startTracking(): Boolean {
            if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED &&
                checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
                runOnUiThread { requestPermissions(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION), REQUEST_LOCATION) }
                return false
            }
            val intent = Intent(this@MainActivity, RunFitLocationService::class.java).setAction(RunFitLocationService.ACTION_START)
            if (Build.VERSION.SDK_INT >= 26) startForegroundService(intent) else startService(intent)
            return true
        }
        @JavascriptInterface fun stopTracking() {
            stopService(Intent(this@MainActivity, RunFitLocationService::class.java))
        }
        @JavascriptInterface fun pickLocalMusic() {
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
        @JavascriptInterface fun pauseLocalMusic() { startService(Intent(this@MainActivity, RunFitMusicService::class.java).setAction(RunFitMusicService.ACTION_PAUSE)) }
        @JavascriptInterface fun resumeLocalMusic() { startService(Intent(this@MainActivity, RunFitMusicService::class.java).setAction(RunFitMusicService.ACTION_RESUME)) }
        @JavascriptInterface fun stopLocalMusic() { startService(Intent(this@MainActivity, RunFitMusicService::class.java).setAction(RunFitMusicService.ACTION_STOP)) }

    }

    @Deprecated("Activity result callback")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == REQUEST_FOLDER && resultCode == RESULT_OK) {
            val uri = data?.data ?: return
            val flags = data.flags and (Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
            contentResolver.takePersistableUriPermission(uri, flags)
            prefs.edit().putString("tree_uri", uri.toString()).apply()
            web.evaluateJavascript("window.dispatchEvent(new Event('runfit-storage-ready'));", null)
        }
        else if (requestCode == REQUEST_AUDIO && resultCode == RESULT_OK) {
            val rootUri = prefs.getString("tree_uri", null)?.let { Uri.parse(it) }
            if (rootUri == null) {
                web.evaluateJavascript("window.dispatchEvent(new CustomEvent('runfit-music-error',{detail:{message:'Choose the RunFit storage folder first.'}}));", null)
                return
            }
            try {
                val root = DocumentFile.fromTreeUri(this, rootUri) ?: return
                val musicDir = root.findFile("Music") ?: root.createDirectory("Music") ?: return
                val selectedUris = mutableListOf<Uri>()
                data?.clipData?.let { clip -> for (i in 0 until clip.itemCount) selectedUris.add(clip.getItemAt(i).uri) } ?: data?.data?.let { selectedUris.add(it) }
                val imported = JSONArray()
                selectedUris.forEach { source ->
                    try {
                        val displayName = queryDisplayName(source) ?: "audio_" + System.currentTimeMillis() + ".audio"
                        val mime = contentResolver.getType(source) ?: "audio/*"
                        val safeName = displayName.replace(Regex("[^A-Za-z0-9._ -]"), "_")
                        val target = musicDir.createFile(mime, safeName) ?: return@forEach
                        contentResolver.openInputStream(source)?.use { input -> contentResolver.openOutputStream(target.uri, "w")?.use { output -> input.copyTo(output) } }
                        imported.put(JSONObject().put("id", target.uri.toString()).put("uri", target.uri.toString()).put("name", safeName).put("title", safeName).put("type", "local"))
                    } catch (_: Exception) {}
                }
                web.evaluateJavascript("window.dispatchEvent(new CustomEvent('runfit-audio-imported',{detail:{tracks:" + imported.toString() + "}}));", null)
            } catch (_: Exception) {
                web.evaluateJavascript("window.dispatchEvent(new CustomEvent('runfit-music-error',{detail:{message:'Could not import audio into RunFit/Music.'}}));", null)
            }
        }
    }


    private fun queryDisplayName(uri: Uri): String? {
        contentResolver.query(uri, arrayOf(android.provider.OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
            if (cursor.moveToFirst()) return cursor.getString(0)
        }
        return null
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == REQUEST_LOCATION) {
            val granted = checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
                checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
            web.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('runfit-location-permission',{detail:{granted:$granted}}));",
                null
            )
        }
    }

    companion object { private const val REQUEST_FOLDER = 401; private const val REQUEST_LOCATION = 402; private const val REQUEST_AUDIO = 403 }
}

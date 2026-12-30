package com.sahoo.runfit

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Intent
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import com.google.android.gms.location.*

class RunFitLocationService : Service() {
    private lateinit var client: FusedLocationProviderClient
    private var wakeLock: PowerManager.WakeLock? = null
    private val callback = object : LocationCallback() {
        override fun onLocationResult(result: LocationResult) {
            result.locations.forEach { location ->
                sendBroadcast(Intent(ACTION_LOCATION).setPackage(packageName)
                    .putExtra("lat", location.latitude)
                    .putExtra("lng", location.longitude)
                    .putExtra("accuracy", location.accuracy))
            }
        }
    }

    override fun onCreate() {
        super.onCreate()
        client = LocationServices.getFusedLocationProviderClient(this)
        createChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_START) {
            startForeground(NOTIFICATION_ID, notification())
            val power = getSystemService(POWER_SERVICE) as PowerManager
            wakeLock = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "RunFit::GpsTracking").apply { setReferenceCounted(false); acquire() }
            val request = LocationRequest.Builder(Priority.PRIORITY_HIGH_ACCURACY, 2000L)
                .setMinUpdateDistanceMeters(2f).build()
            try { client.requestLocationUpdates(request, callback, mainLooper) } catch (_: SecurityException) { stopSelf() }
        }
        return START_STICKY
    }

    override fun onDestroy() {
        if (::client.isInitialized) client.removeLocationUpdates(callback)
        if (wakeLock?.isHeld == true) wakeLock?.release()
        wakeLock = null
        super.onDestroy()
    }
    override fun onBind(intent: Intent?): IBinder? = null

    private fun createChannel() {
        if (Build.VERSION.SDK_INT >= 26) {
            val manager = getSystemService(NotificationManager::class.java)
            manager.createNotificationChannel(NotificationChannel(CHANNEL_ID, "RunFit GPS tracking", NotificationManager.IMPORTANCE_LOW))
        }
    }
    private fun notification(): Notification {
        val builder = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, CHANNEL_ID) else Notification.Builder(this)
        return builder.setContentTitle("RunFit is tracking your run").setContentText("GPS tracking is active").setSmallIcon(android.R.drawable.ic_menu_mylocation).setOngoing(true).build()
    }
    companion object {
        const val ACTION_START = "com.sahoo.runfit.START_GPS"
        const val ACTION_LOCATION = "com.sahoo.runfit.LOCATION"
        private const val CHANNEL_ID = "runfit_gps"
        private const val NOTIFICATION_ID = 2001
    }
}

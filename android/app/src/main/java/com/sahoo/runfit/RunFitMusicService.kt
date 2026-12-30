package com.sahoo.runfit

import android.content.Intent
import androidx.media3.common.MediaItem
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.session.MediaSession
import androidx.media3.session.MediaSessionService
import org.json.JSONArray

class RunFitMusicService : MediaSessionService() {
    private var player: ExoPlayer? = null
    private var mediaSession: MediaSession? = null

    override fun onCreate() {
        super.onCreate()
        val audioPlayer = ExoPlayer.Builder(this).build()
        audioPlayer.setAudioAttributes(AudioAttributes.Builder().setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_MUSIC).build(), true)
        player = audioPlayer
        mediaSession = MediaSession.Builder(this, audioPlayer).build()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_PLAY -> intent.getStringExtra(EXTRA_URI)?.takeIf { it.isNotBlank() }?.let {
                player?.setMediaItem(MediaItem.fromUri(it)); player?.prepare(); player?.play()
            }
            ACTION_PLAY_QUEUE -> {
                val raw = intent.getStringExtra(EXTRA_QUEUE) ?: "[]"
                val startIndex = intent.getIntExtra(EXTRA_INDEX, 0)
                val items = mutableListOf<MediaItem>()
                try {
                    val array = JSONArray(raw)
                    for (i in 0 until array.length()) array.optString(i).takeIf { it.isNotBlank() }?.let { items.add(MediaItem.fromUri(it)) }
                } catch (_: Exception) {}
                if (items.isNotEmpty()) {
                    player?.setMediaItems(items, startIndex.coerceIn(0, items.lastIndex), 0L)
                    player?.prepare(); player?.play()
                }
            }
            ACTION_PAUSE -> player?.pause()
            ACTION_RESUME -> player?.play()
            ACTION_STOP -> { player?.stop(); stopSelf() }
        }
        return super.onStartCommand(intent, flags, startId)
    }

    override fun onGetSession(controllerInfo: MediaSession.ControllerInfo): MediaSession? = mediaSession
    override fun onDestroy() {
        mediaSession?.release()
        player?.release()
        mediaSession = null; player = null
        super.onDestroy()
    }

    companion object {
        const val ACTION_PLAY = "com.sahoo.runfit.music.PLAY"
        const val ACTION_PLAY_QUEUE = "com.sahoo.runfit.music.PLAY_QUEUE"
        const val ACTION_PAUSE = "com.sahoo.runfit.music.PAUSE"
        const val ACTION_RESUME = "com.sahoo.runfit.music.RESUME"
        const val ACTION_STOP = "com.sahoo.runfit.music.STOP"
        const val EXTRA_URI = "uri"
        const val EXTRA_QUEUE = "queue"
        const val EXTRA_INDEX = "index"
    }
}

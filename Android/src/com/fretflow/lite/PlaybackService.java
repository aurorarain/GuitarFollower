package com.fretflow.lite;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;

/** Keeps playback (示范琴、原声、分轨、伴奏、节拍器) running while 弦境 is in the background. */
public class PlaybackService extends Service {
    static final String CHANNEL = "playback";
    static final String PAUSE = "com.fretflow.lite.PAUSE";

    @Override
    public int onStartCommand(Intent intent, int flags, int id) {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL) == null) {
            NotificationChannel c = new NotificationChannel(CHANNEL, "后台播放", NotificationManager.IMPORTANCE_LOW);
            c.setDescription("弦境在后台继续播放练习音频时显示");
            nm.createNotificationChannel(c);
        }
        int imm = Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0;
        Intent open = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
        PendingIntent back = PendingIntent.getActivity(this, 0, open, imm | PendingIntent.FLAG_UPDATE_CURRENT);
        PendingIntent pause = PendingIntent.getBroadcast(this, 1, new Intent(PAUSE).setPackage(getPackageName()), imm | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CHANNEL) : new Notification.Builder(this);
        b.setSmallIcon(android.R.drawable.ic_media_play)
         .setContentTitle("弦境 正在后台播放")
         .setContentText("点按返回练习")
         .setContentIntent(back)
         .setOngoing(true)
         .addAction(new Notification.Action.Builder(android.R.drawable.ic_media_pause, "暂停", pause).build());
        if (Build.VERSION.SDK_INT >= 29) startForeground(7, b.build(), ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        else startForeground(7, b.build());
        return START_NOT_STICKY;
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }
}

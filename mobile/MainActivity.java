package com.jetuil.chatverdict;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.util.ArrayList;

/** Reçoit la discussion partagée par WhatsApp et la dépose dans le cache, où la page la lit. */
public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle state) {
        if (state == null) receive(getIntent());
        super.onCreate(state);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (receive(intent)) getBridge().triggerWindowJSEvent("sharedFile");
    }

    private boolean receive(Intent intent) {
        if (intent == null || intent.getAction() == null) return false;
        ArrayList<Uri> uris = new ArrayList<>();
        if (Intent.ACTION_SEND_MULTIPLE.equals(intent.getAction())) {
            ArrayList<Uri> many = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
            if (many != null) uris.addAll(many);
        } else if (Intent.ACTION_SEND.equals(intent.getAction())) {
            Uri one = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if (one != null) uris.add(one);
        }
        for (Uri uri : uris) {
            // Uniquement un contenu fourni par une autre application, jamais un chemin de fichier
            if (uri == null || !"content".equals(uri.getScheme())) continue;
            String type = getContentResolver().getType(uri);
            if (type != null && (type.startsWith("image/") || type.startsWith("video/") || type.startsWith("audio/"))) continue;
            try (InputStream in = getContentResolver().openInputStream(uri);
                 FileOutputStream out = new FileOutputStream(new File(getCacheDir(), "shared.bin"))) {
                byte[] buf = new byte[65536];
                for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
                return true;
            } catch (Exception ignored) { }
        }
        return false;
    }
}

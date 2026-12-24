package com.jetuil.ocr;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Rect;
import android.util.Base64;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;

@CapacitorPlugin(name = "Ocr")
public class OcrPlugin extends Plugin {
    @PluginMethod
    public void read(PluginCall call) {
        String base64 = call.getString("base64");
        byte[] data = base64 == null ? new byte[0] : Base64.decode(base64, Base64.DEFAULT);
        Bitmap image = BitmapFactory.decodeByteArray(data, 0, data.length);
        if (image == null) { call.reject("Image illisible"); return; }
        double width = image.getWidth(), height = image.getHeight();
        TextRecognizer reader = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
        reader.process(InputImage.fromBitmap(image, 0)).addOnCompleteListener(task -> {
            reader.close();
            if (!task.isSuccessful()) { call.reject("Lecture impossible"); return; }
            JSArray lines = new JSArray();
            for (Text.TextBlock block : task.getResult().getTextBlocks()) for (Text.Line line : block.getLines()) {
                Rect box = line.getBoundingBox();
                if (box == null) continue;
                JSObject item = new JSObject();
                item.put("text", line.getText());
                item.put("x", box.left / width);
                item.put("y", box.top / height);
                item.put("w", box.width() / width);
                item.put("h", box.height() / height);
                lines.put(item);
            }
            JSObject result = new JSObject();
            result.put("lines", lines);
            call.resolve(result);
        });
    }
}

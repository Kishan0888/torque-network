package in.torquenetwork.app;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;

import org.json.JSONObject;

/**
 * Torque Network app: the member dashboard (bundled web app) in a Capacitor WebView.
 *
 * Also receives links shared from Instagram / LinkedIn ("Share → Torque Network") and
 * opens "Submit your Post" with the link filled in.
 */
public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        String text = sharedText(getIntent());
        if (text != null && getBridge() != null) {
            // Cold start from the share sheet: open the submit page directly.
            Uri url = Uri.parse("https://localhost/dashboard/submit").buildUpon()
                .appendQueryParameter("shared", text)
                .appendQueryParameter("platform", platformOf(text))
                .build();
            getBridge().getWebView().loadUrl(url.toString());
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        String text = sharedText(intent);
        if (text == null || getBridge() == null) return;
        // App already open: tell the web app (see src/lib/appNative.js).
        try {
            JSONObject detail = new JSONObject();
            detail.put("text", text);
            detail.put("platform", platformOf(text));
            WebView webView = getBridge().getWebView();
            webView.post(() -> webView.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('torqueShared', { detail: " + detail + " }))", null));
        } catch (Exception ignored) {
        }
    }

    private static String sharedText(Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())) return null;
        if (!"text/plain".equals(intent.getType())) return null;
        String text = intent.getStringExtra(Intent.EXTRA_TEXT);
        return text == null || text.trim().isEmpty() ? null : text.trim();
    }

    private static String platformOf(String text) {
        String t = text.toLowerCase();
        if (t.contains("linkedin.com") || t.contains("lnkd.in")) return "linkedin";
        if (t.contains("instagram.com") || t.contains("instagr.am")) return "instagram";
        return "";
    }
}

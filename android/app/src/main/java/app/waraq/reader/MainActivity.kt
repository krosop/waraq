package app.waraq.reader

import android.annotation.SuppressLint
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.OpenableColumns
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.File
import java.io.FileOutputStream

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    @Volatile private var pendingPdfUri: Uri? = null
    @Volatile private var pendingPdfName: String? = null
    private var pageReady = false

    private val openDocLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val callback = filePathCallback
        filePathCallback = null
        if (callback == null) return@registerForActivityResult
        if (result.resultCode == RESULT_OK) {
            val uri = result.data?.data
            if (uri != null) {
                callback.onReceiveValue(arrayOf(uri))
                return@registerForActivityResult
            }
        }
        callback.onReceiveValue(null)
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WindowCompat.setDecorFitsSystemWindows(window, true)

        webView = WebView(this)
        setContentView(webView)

        ViewCompat.setOnApplyWindowInsetsListener(webView) { view, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            WindowInsetsCompat.CONSUMED
        }

        val settings = webView.settings
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.databaseEnabled = true
        settings.allowFileAccess = false
        settings.allowContentAccess = true
        settings.builtInZoomControls = false
        settings.displayZoomControls = false
        settings.useWideViewPort = true
        settings.loadWithOverviewMode = true
        settings.mediaPlaybackRequiresUserGesture = false
        settings.cacheMode = WebSettings.LOAD_DEFAULT
        settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW

        webView.addJavascriptInterface(WaraqBridge(), "WaraqAndroid")
        webView.webViewClient = LocalAssetsClient()
        webView.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                view: WebView?,
                callback: ValueCallback<Array<Uri>>?,
                params: FileChooserParams?
            ): Boolean {
                filePathCallback?.onReceiveValue(null)
                filePathCallback = callback
                val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "application/pdf"
                }
                return try {
                    openDocLauncher.launch(intent)
                    true
                } catch (e: Exception) {
                    filePathCallback?.onReceiveValue(null)
                    filePathCallback = null
                    false
                }
            }
        }

        capturePdfIntent(intent)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                webView.evaluateJavascript("Boolean(window.__waraqHandleBack && window.__waraqHandleBack())") { value ->
                    if (value != "true") {
                        isEnabled = false
                        onBackPressedDispatcher.onBackPressed()
                        isEnabled = true
                    }
                }
            }
        })

        webView.loadUrl("https://$VIRTUAL_HOST/pdf-reader.html")
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (capturePdfIntent(intent) && pageReady) {
            dispatchPendingPdfToJs()
        }
    }

    private fun capturePdfIntent(intent: Intent?): Boolean {
        if (intent == null) return false
        val uri: Uri? = when (intent.action) {
            Intent.ACTION_VIEW -> intent.data
            Intent.ACTION_SEND -> {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
                } else {
                    @Suppress("DEPRECATION")
                    intent.getParcelableExtra(Intent.EXTRA_STREAM)
                }
            }
            else -> null
        }
        if (uri == null) return false
        pendingPdfUri = uri
        pendingPdfName = resolveDisplayName(uri) ?: "document.pdf"
        return true
    }

    private fun resolveDisplayName(uri: Uri): String? {
        return try {
            contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
                if (cursor.moveToFirst()) cursor.getString(0) else null
            }
        } catch (_: Exception) {
            uri.lastPathSegment
        }
    }

    private fun dispatchPendingPdfToJs() {
        val name = pendingPdfName ?: return
        val quoted = JSONObject.quote(name)
        webView.post {
            webView.evaluateJavascript("window.__openAndroidIntentPdf && window.__openAndroidIntentPdf($quoted)", null)
        }
    }

    private inner class LocalAssetsClient : WebViewClient() {
        override fun onPageFinished(view: WebView?, url: String?) {
            pageReady = true
            if (pendingPdfUri != null) {
                dispatchPendingPdfToJs()
            }
        }

        override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
            val host = request?.url?.host
            return host != VIRTUAL_HOST
        }

        override fun shouldInterceptRequest(view: WebView?, request: WebResourceRequest?): WebResourceResponse? {
            val url = request?.url ?: return null
            if (url.host != VIRTUAL_HOST) {
                return WebResourceResponse(
                    "text/plain",
                    "UTF-8",
                    403,
                    "Blocked",
                    emptyMap(),
                    ByteArrayInputStream(ByteArray(0))
                )
            }

            val path = (url.path ?: "/").removePrefix("/")
            if (path == "__intent__/current.pdf") {
                val uri = pendingPdfUri ?: return notFoundResponse()
                return try {
                    val stream = contentResolver.openInputStream(uri) ?: return notFoundResponse()
                    WebResourceResponse(
                        "application/pdf",
                        null,
                        200,
                        "OK",
                        mapOf("Cache-Control" to "no-store", "Access-Control-Allow-Origin" to "*"),
                        stream
                    )
                } catch (_: Exception) {
                    notFoundResponse()
                }
            }

            val targetPath = if (path.isEmpty()) "index.html" else path
            val candidates = if (targetPath.endsWith(".gz")) {
                listOf("www/$targetPath.raw", "www/$targetPath")
            } else {
                listOf("www/$targetPath")
            }
            for (assetPath in candidates) {
                try {
                    val stream = assets.open(assetPath)
                    val mime = guessMime(targetPath)
                    val encoding = if (mime.startsWith("text/") || mime == "application/json" || mime == "image/svg+xml") "UTF-8" else null
                    return WebResourceResponse(
                        mime,
                        encoding,
                        200,
                        "OK",
                        mapOf("Access-Control-Allow-Origin" to "*", "Cache-Control" to "public, max-age=31536000"),
                        stream
                    )
                } catch (_: Exception) {
                }
            }
            return notFoundResponse()
        }

        private fun notFoundResponse(): WebResourceResponse =
            WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", emptyMap(), ByteArrayInputStream(ByteArray(0)))

        private fun guessMime(path: String): String {
            val lower = path.lowercase()
            return when {
                lower.endsWith(".html") || lower.endsWith(".htm") -> "text/html"
                lower.endsWith(".js") || lower.endsWith(".mjs") -> "text/javascript"
                lower.endsWith(".css") -> "text/css"
                lower.endsWith(".wasm") -> "application/wasm"
                lower.endsWith(".svg") -> "image/svg+xml"
                lower.endsWith(".png") -> "image/png"
                lower.endsWith(".jpg") || lower.endsWith(".jpeg") -> "image/jpeg"
                lower.endsWith(".webp") -> "image/webp"
                lower.endsWith(".json") || lower.endsWith(".webmanifest") -> "application/json"
                lower.endsWith(".gz") || lower.endsWith(".bcmap") || lower.endsWith(".pfb") -> "application/octet-stream"
                lower.endsWith(".ttf") -> "font/ttf"
                lower.endsWith(".pdf") -> "application/pdf"
                else -> "application/octet-stream"
            }
        }
    }

    private inner class WaraqBridge {
        @JavascriptInterface
        fun isNativeApp(): Boolean = true

        @JavascriptInterface
        fun getPendingPdfName(): String = pendingPdfName ?: ""

        @JavascriptInterface
        fun clearPendingPdf() {
            pendingPdfUri = null
            pendingPdfName = null
        }

        @JavascriptInterface
        fun setStatusBarTheme(theme: String, bgHex: String) {
            runOnUiThread {
                try {
                    val color = Color.parseColor(bgHex)
                    @Suppress("DEPRECATION")
                    window.statusBarColor = color
                    @Suppress("DEPRECATION")
                    window.navigationBarColor = color
                    val lightBars = theme != "dark"
                    val controller = WindowInsetsControllerCompat(window, window.decorView)
                    controller.isAppearanceLightStatusBars = lightBars
                    controller.isAppearanceLightNavigationBars = lightBars
                } catch (_: Exception) {
                }
            }
        }

        @JavascriptInterface
        fun shareText(text: String, title: String) {
            runOnUiThread {
                val intent = Intent(Intent.ACTION_SEND).apply {
                    type = "text/plain"
                    putExtra(Intent.EXTRA_SUBJECT, title)
                    putExtra(Intent.EXTRA_TEXT, text)
                }
                startActivity(Intent.createChooser(intent, "Share text"))
            }
        }

        @JavascriptInterface
        fun sharePdfBase64(base64: String, fileName: String): Boolean {
            return try {
                val safeName = fileName.replace(Regex("[^a-zA-Z0-9._\\- ]"), "_").ifBlank { "document.pdf" }
                val finalName = if (safeName.lowercase().endsWith(".pdf")) safeName else "$safeName.pdf"
                val dir = File(cacheDir, "shared").apply { mkdirs() }
                // Clean old shared files
                dir.listFiles()?.forEach { it.delete() }
                val outFile = File(dir, finalName)
                val bytes = Base64.decode(base64, Base64.DEFAULT)
                FileOutputStream(outFile).use { it.write(bytes) }

                val uri = FileProvider.getUriForFile(this@MainActivity, "$packageName.fileprovider", outFile)
                runOnUiThread {
                    val intent = Intent(Intent.ACTION_SEND).apply {
                        type = "application/pdf"
                        putExtra(Intent.EXTRA_STREAM, uri)
                        putExtra(Intent.EXTRA_SUBJECT, finalName)
                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    }
                    startActivity(Intent.createChooser(intent, "Share PDF"))
                }
                true
            } catch (_: Exception) {
                false
            }
        }
    }

    override fun onDestroy() {
        webView.destroy()
        super.onDestroy()
    }

    companion object {
        private const val VIRTUAL_HOST = "appassets.androidplatform.net"
    }
}

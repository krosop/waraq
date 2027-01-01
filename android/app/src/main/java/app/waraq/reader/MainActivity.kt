package app.waraq.reader

import android.annotation.SuppressLint
import android.content.ClipData
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.print.PrintAttributes
import android.print.PrintManager
import android.provider.MediaStore
import android.provider.OpenableColumns
import android.provider.Settings
import android.util.Base64
import android.view.View
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.LinearLayout
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.ByteArrayInputStream
import java.io.File
import java.io.FileOutputStream
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.URLDecoder
import java.util.concurrent.Executors

class MainActivity : AppCompatActivity() {

    private lateinit var rootLayout: LinearLayout
    private lateinit var topInsetSpacer: View
    private lateinit var bottomInsetSpacer: View
    private lateinit var webView: WebView
    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private var pendingCaptureUri: Uri? = null
    private var pageReady = false

    private val openDocLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val callback = filePathCallback
        filePathCallback = null
        val captureUri = pendingCaptureUri
        pendingCaptureUri = null
        if (callback == null) return@registerForActivityResult
        if (result.resultCode == RESULT_OK) {
            val uris = ArrayList<Uri>()
            if (captureUri != null) {
                uris.add(captureUri)
            } else {
                val data = result.data
                val clip = data?.clipData
                if (clip != null) {
                    for (i in 0 until clip.itemCount) {
                        clip.getItemAt(i)?.uri?.let { uris.add(it) }
                    }
                } else {
                    data?.data?.let { uris.add(it) }
                }
            }
            if (uris.isNotEmpty()) {
                callback.onReceiveValue(uris.toTypedArray())
                return@registerForActivityResult
            }
        }
        callback.onReceiveValue(null)
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Explicit edge-to-edge: Android 15 (targetSdk 35) enforces it unconditionally,
        // and WebView ignores View.paddingTop for its HTML viewport. Physical spacer Views
        // guarantee the WebView stays strictly below status bar/cutout and above nav bar/IME.
        WindowCompat.setDecorFitsSystemWindows(window, false)
        @Suppress("DEPRECATION")
        window.statusBarColor = Color.TRANSPARENT
        @Suppress("DEPRECATION")
        window.navigationBarColor = Color.TRANSPARENT
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.isNavigationBarContrastEnforced = false
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.attributes.layoutInDisplayCutoutMode =
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            window.attributes.layoutInDisplayCutoutMode =
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
        }

        val initialTopColor = "#0F0F10"
        val initialBottomColor = "#080808"

        rootLayout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.MATCH_PARENT
            )
            setBackgroundColor(Color.parseColor(initialBottomColor))
        }

        topInsetSpacer = View(this).apply {
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                0
            )
            setBackgroundColor(Color.parseColor(initialTopColor))
        }

        webView = WebView(this).apply {
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                0,
                1f
            )
            setBackgroundColor(Color.parseColor(initialBottomColor))
        }

        bottomInsetSpacer = View(this).apply {
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                0
            )
            setBackgroundColor(Color.parseColor(initialBottomColor))
        }

        rootLayout.addView(topInsetSpacer)
        rootLayout.addView(webView)
        rootLayout.addView(bottomInsetSpacer)
        setContentView(rootLayout)

        applySystemBarAppearance(isDark = true, topColorHex = initialTopColor, bottomColorHex = initialBottomColor)

        ViewCompat.setOnApplyWindowInsetsListener(rootLayout) { view, insets ->
            val bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
            )
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
            val topParams = topInsetSpacer.layoutParams
            if (topParams.height != bars.top) {
                topParams.height = bars.top
                topInsetSpacer.layoutParams = topParams
            }
            val bottomHeight = maxOf(bars.bottom, ime.bottom)
            val bottomParams = bottomInsetSpacer.layoutParams
            if (bottomParams.height != bottomHeight) {
                bottomParams.height = bottomHeight
                bottomInsetSpacer.layoutParams = bottomParams
            }
            view.setPadding(bars.left, 0, bars.right, 0)
            WindowInsetsCompat.CONSUMED
        }
        ViewCompat.requestApplyInsets(rootLayout)

        val settings = webView.settings
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        @Suppress("DEPRECATION")
        settings.databaseEnabled = true
        settings.allowFileAccess = false
        settings.allowContentAccess = true
        settings.builtInZoomControls = false
        settings.displayZoomControls = false
        settings.useWideViewPort = true
        settings.loadWithOverviewMode = true
        settings.mediaPlaybackRequiresUserGesture = false
        settings.cacheMode = WebSettings.LOAD_NO_CACHE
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
                pendingCaptureUri = null
                if (callback == null) return false
                val accept = params?.acceptTypes?.filter { it.isNotBlank() } ?: emptyList()
                var wantsImage = accept.any { it.startsWith("image/") || it.contains("image") }
                var wantsPdf = accept.any { it.contains("pdf") }
                if (!wantsImage && !wantsPdf) wantsPdf = true
                val wantsCamera = params?.isCaptureEnabled == true && wantsImage && !wantsPdf

                if (wantsCamera) {
                    try {
                        val dir = File(cacheDir, "captures").apply { mkdirs() }
                        dir.listFiles()?.forEach { it.delete() }
                        val outFile = File(dir, "scan-${System.currentTimeMillis()}.jpg")
                        val uri = FileProvider.getUriForFile(this@MainActivity, "$packageName.fileprovider", outFile)
                        pendingCaptureUri = uri
                        val intent = Intent(MediaStore.ACTION_IMAGE_CAPTURE).apply {
                            putExtra(MediaStore.EXTRA_OUTPUT, uri)
                            clipData = ClipData.newRawUri("output", uri)
                            addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
                        }
                        openDocLauncher.launch(intent)
                        return true
                    } catch (_: Exception) {
                        pendingCaptureUri = null
                    }
                }

                val mimeTypes = ArrayList<String>()
                if (wantsPdf) mimeTypes.add("application/pdf")
                if (wantsImage) mimeTypes.add("image/*")
                val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    if (params?.mode == FileChooserParams.MODE_OPEN_MULTIPLE) {
                        putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                    }
                    type = if (mimeTypes.size == 1) mimeTypes[0] else "*/*"
                    if (mimeTypes.size > 1) {
                        putExtra(Intent.EXTRA_MIME_TYPES, mimeTypes.toTypedArray())
                    }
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

        val prefs = getSharedPreferences("waraq_meta", Context.MODE_PRIVATE)
        val currentVer = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            packageManager.getPackageInfo(packageName, 0).longVersionCode
        } else {
            @Suppress("DEPRECATION")
            packageManager.getPackageInfo(packageName, 0).versionCode.toLong()
        }
        if (prefs.getLong("last_version_code", -1L) != currentVer) {
            webView.clearCache(true)
            prefs.edit().putLong("last_version_code", currentVer).apply()
        }

        val port = LocalAssetServer.ensureStarted(applicationContext)
        webView.loadUrl("http://$LOOPBACK_HOST:$port/pdf-reader.html")
    }

    private fun applySystemBarAppearance(isDark: Boolean, topColorHex: String, bottomColorHex: String) {
        val topColor = Color.parseColor(topColorHex)
        val bottomColor = Color.parseColor(bottomColorHex)
        topInsetSpacer.setBackgroundColor(topColor)
        bottomInsetSpacer.setBackgroundColor(bottomColor)
        rootLayout.setBackgroundColor(bottomColor)
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.isAppearanceLightStatusBars = !isDark
        controller.isAppearanceLightNavigationBars = !isDark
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
        if ((intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return false
        val uri: Uri? = when (intent.action) {
            Intent.ACTION_VIEW -> intent.data
            Intent.ACTION_SEND -> {
                val streamUri = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
                } else {
                    @Suppress("DEPRECATION")
                    intent.getParcelableExtra(Intent.EXTRA_STREAM)
                }
                streamUri ?: intent.clipData?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.uri
            }
            else -> null
        }
        if (uri == null) return false
        val name = resolveDisplayName(uri) ?: "document.pdf"
        // Clear action so configuration changes never re-capture the same intent.
        intent.action = null
        synchronized(intentLock) {
            pendingIntentToken++
            pendingPdfUri = uri
            pendingPdfName = name
            android.util.Log.i("WaraqIntent", "CAPTURED token=$pendingIntentToken name=$name")
        }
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
        webView.post {
            webView.evaluateJavascript("window.__checkAndroidIntent && window.__checkAndroidIntent()", null)
        }
    }

    private inner class LocalAssetsClient : WebViewClient() {
        override fun onPageFinished(view: WebView?, url: String?) {
            pageReady = true
            val hasPending = synchronized(intentLock) { pendingPdfUri != null && claimedIntentToken != pendingIntentToken }
            if (hasPending) {
                dispatchPendingPdfToJs()
            }
        }

        override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
            return request?.url?.host != LOOPBACK_HOST
        }

        override fun shouldInterceptRequest(view: WebView?, request: WebResourceRequest?): WebResourceResponse? {
            val host = request?.url?.host ?: return null
            if (host == LOOPBACK_HOST) {
                return null
            }
            return WebResourceResponse(
                "text/plain",
                "UTF-8",
                403,
                "Blocked",
                emptyMap(),
                ByteArrayInputStream(ByteArray(0))
            )
        }
    }

    private inner class WaraqBridge {
        @JavascriptInterface
        fun isNativeApp(): Boolean = true

        @JavascriptInterface
        fun claimPendingPdf(): String {
            synchronized(intentLock) {
                if (pendingPdfUri == null || claimedIntentToken == pendingIntentToken) return ""
                claimedIntentToken = pendingIntentToken
                val json = JSONObject()
                    .put("token", pendingIntentToken.toString())
                    .put("name", pendingPdfName ?: "document.pdf")
                    .toString()
                android.util.Log.i("WaraqIntent", "CLAIMED token=$pendingIntentToken")
                return json
            }
        }

        @JavascriptInterface
        fun clearPendingPdf(tokenStr: String) {
            val tok = tokenStr.toLongOrNull()
            synchronized(intentLock) {
                if (tok == null || pendingIntentToken == tok) {
                    pendingPdfUri = null
                    pendingPdfName = null
                    android.util.Log.i("WaraqIntent", "CLEARED token=$tokenStr")
                }
            }
        }

        @JavascriptInterface
        fun setStatusBarTheme(theme: String, bgHex: String) {
            runOnUiThread {
                try {
                    val isDark = theme == "dark"
                    val topColorHex = when (theme) {
                        "dark" -> "#0F0F10"
                        "sepia" -> "#FBF6E8"
                        else -> "#FFFFFF"
                    }
                    applySystemBarAppearance(isDark = isDark, topColorHex = topColorHex, bottomColorHex = bgHex)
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

        private fun sanitizeName(fileName: String?, fallback: String, forceExt: String?): String {
            var safe = (fileName ?: "").replace(Regex("[^\\p{L}\\p{N}._\\- ]"), "_").trim().ifBlank { fallback }
            if (safe.length > 120) safe = safe.take(120)
            if (forceExt != null && !safe.lowercase().endsWith(forceExt)) safe += forceExt
            return safe
        }

        @JavascriptInterface
        fun shareBase64(base64: String, fileName: String, mime: String): Boolean {
            return try {
                val safeMime = mime.ifBlank { "application/octet-stream" }
                val isPdf = safeMime == "application/pdf"
                val finalName = sanitizeName(fileName, if (isPdf) "document.pdf" else "file", if (isPdf) ".pdf" else null)
                val dir = File(cacheDir, "shared").apply { mkdirs() }
                dir.listFiles()?.forEach { it.delete() }
                val outFile = File(dir, finalName)
                val bytes = Base64.decode(base64, Base64.DEFAULT)
                FileOutputStream(outFile).use { it.write(bytes) }

                val uri = FileProvider.getUriForFile(this@MainActivity, "$packageName.fileprovider", outFile)
                runOnUiThread {
                    val intent = Intent(Intent.ACTION_SEND).apply {
                        type = safeMime
                        putExtra(Intent.EXTRA_STREAM, uri)
                        putExtra(Intent.EXTRA_SUBJECT, finalName)
                        clipData = ClipData.newUri(contentResolver, finalName, uri)
                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    }
                    startActivity(Intent.createChooser(intent, if (isPdf) "Share PDF" else "Share file"))
                }
                true
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun sharePdfBase64(base64: String, fileName: String): Boolean {
            return shareBase64(base64, fileName, "application/pdf")
        }

        @JavascriptInterface
        fun saveBase64(base64: String, fileName: String, mime: String): String {
            return try {
                val safeMime = mime.ifBlank { "application/octet-stream" }
                val safeName = sanitizeName(fileName, if (safeMime == "application/pdf") "document.pdf" else "file", null)
                val bytes = Base64.decode(base64, Base64.DEFAULT)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    val values = ContentValues().apply {
                        put(MediaStore.MediaColumns.DISPLAY_NAME, safeName)
                        put(MediaStore.MediaColumns.MIME_TYPE, safeMime)
                        put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Waraq")
                        put(MediaStore.MediaColumns.IS_PENDING, 1)
                    }
                    val resolver = contentResolver
                    val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values) ?: return ""
                    try {
                        val out = resolver.openOutputStream(uri) ?: throw IllegalStateException("No output stream")
                        out.use { it.write(bytes) }
                        val done = ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }
                        resolver.update(uri, done, null, null)
                        "Downloads/Waraq/$safeName"
                    } catch (_: Exception) {
                        try { resolver.delete(uri, null, null) } catch (_: Exception) {}
                        ""
                    }
                } else {
                    val dir = File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: filesDir, "Waraq").apply { mkdirs() }
                    val outFile = File(dir, safeName)
                    FileOutputStream(outFile).use { it.write(bytes) }
                    outFile.absolutePath
                }
            } catch (_: Exception) {
                ""
            }
        }

        @JavascriptInterface
        fun printPage() {
            runOnUiThread {
                try {
                    val printManager = getSystemService(Context.PRINT_SERVICE) as PrintManager
                    val adapter = webView.createPrintDocumentAdapter("Waraq document")
                    printManager.print("Waraq document", adapter, PrintAttributes.Builder().build())
                } catch (_: Exception) {
                }
            }
        }

        @JavascriptInterface
        fun openAppSettings() {
            runOnUiThread {
                try {
                    startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName")))
                } catch (_: Exception) {
                }
            }
        }

        @JavascriptInterface
        fun exitApp() {
            runOnUiThread {
                try { finishAndRemoveTask() } catch (_: Exception) { finish() }
            }
        }
    }

    private object LocalAssetServer {
        private val pool = Executors.newCachedThreadPool()
        private var serverSocket: ServerSocket? = null
        private var port: Int = 0

        @Synchronized
        fun ensureStarted(appContext: Context): Int {
            if (serverSocket != null && !serverSocket!!.isClosed && port > 0) return port
            val loopback = InetAddress.getByName(LOOPBACK_HOST)
            val candidates = (18473..18480).toList() + listOf(0)
            var socket: ServerSocket? = null
            for (candidate in candidates) {
                try {
                    socket = ServerSocket(candidate, 32, loopback)
                    break
                } catch (_: Exception) {
                }
            }
            val bound = socket ?: error("Could not bind local loopback asset server")
            serverSocket = bound
            port = bound.localPort
            Thread({
                while (!bound.isClosed) {
                    try {
                        val client = bound.accept()
                        pool.execute { handle(client, appContext) }
                    } catch (_: Exception) {
                        if (bound.isClosed) break
                    }
                }
            }, "WaraqAssetServer").apply {
                isDaemon = true
                start()
            }
            return port
        }

        private fun handle(socket: Socket, appContext: Context) {
            socket.use { s ->
                try {
                    s.soTimeout = 15000
                    val input = BufferedInputStream(s.getInputStream())
                    val requestLine = readAsciiLine(input) ?: return
                    // Drain request headers until blank line
                    while (true) {
                        val h = readAsciiLine(input) ?: break
                        if (h.isEmpty()) break
                    }
                    val parts = requestLine.split(" ")
                    if (parts.size < 2) return
                    val method = parts[0].uppercase()
                    val out = s.getOutputStream()
                    if (method != "GET" && method != "HEAD") {
                        writeEmpty(out, "405 Method Not Allowed")
                        return
                    }

                    val rawPath = parts[1].substringBefore("?").substringBefore("#")
                    val decoded = URLDecoder.decode(rawPath, "UTF-8").removePrefix("/")
                    if (decoded.contains("..")) {
                        writeEmpty(out, "403 Forbidden")
                        return
                    }
                    val targetPath = if (decoded.isEmpty()) "index.html" else decoded

                    if (targetPath == "__intent__/current.pdf") {
                        val (uri, tok) = synchronized(intentLock) { pendingPdfUri to pendingIntentToken }
                        if (uri == null) {
                            writeEmpty(out, "404 Not Found")
                            return
                        }
                        android.util.Log.i("WaraqIntent", "FETCHED current.pdf method=$method token=$tok")
                        val stream = try {
                            appContext.contentResolver.openInputStream(uri)
                        } catch (_: Exception) {
                            null
                        }
                        if (stream == null) {
                            writeEmpty(out, "404 Not Found")
                            return
                        }
                        stream.use { ins ->
                            val header = (
                                "HTTP/1.1 200 OK\r\n" +
                                    "Content-Type: application/pdf\r\n" +
                                    "Cache-Control: no-store\r\n" +
                                    "Access-Control-Allow-Origin: *\r\n" +
                                    "Connection: close\r\n\r\n"
                                ).toByteArray(Charsets.US_ASCII)
                            out.write(header)
                            if (method == "GET") ins.copyTo(out, 65536)
                            out.flush()
                        }
                        return
                    }

                    val assetCandidates = if (targetPath.endsWith(".gz")) {
                        listOf("www/$targetPath.raw", "www/$targetPath")
                    } else {
                        listOf("www/$targetPath")
                    }

                    var bytes: ByteArray? = null
                    for (candidate in assetCandidates) {
                        try {
                            appContext.assets.open(candidate).use { ins ->
                                bytes = ins.readBytes()
                            }
                            break
                        } catch (_: Exception) {
                        }
                    }

                    val body = bytes
                    if (body == null) {
                        writeEmpty(out, "404 Not Found")
                        return
                    }

                    val mime = guessMime(targetPath)
                    val header = (
                        "HTTP/1.1 200 OK\r\n" +
                            "Content-Type: $mime\r\n" +
                            "Content-Length: ${body.size}\r\n" +
                            "Access-Control-Allow-Origin: *\r\n" +
                            "Cache-Control: no-store\r\n" +
                            "Connection: close\r\n\r\n"
                        ).toByteArray(Charsets.US_ASCII)
                    out.write(header)
                    if (method == "GET") out.write(body)
                    out.flush()
                } catch (_: Exception) {
                }
            }
        }

        private fun readAsciiLine(input: BufferedInputStream): String? {
            val sb = StringBuilder()
            while (true) {
                val b = input.read()
                if (b == -1) return if (sb.isEmpty()) null else sb.toString()
                if (b == '\n'.code) return sb.toString()
                if (b != '\r'.code) sb.append(b.toChar())
            }
        }

        private fun writeEmpty(out: java.io.OutputStream, status: String) {
            val header = (
                "HTTP/1.1 $status\r\n" +
                    "Content-Length: 0\r\n" +
                    "Connection: close\r\n\r\n"
                ).toByteArray(Charsets.US_ASCII)
            out.write(header)
            out.flush()
        }

        private fun guessMime(path: String): String {
            val lower = path.lowercase()
            return when {
                lower.endsWith(".html") || lower.endsWith(".htm") -> "text/html; charset=utf-8"
                lower.endsWith(".js") || lower.endsWith(".mjs") -> "text/javascript; charset=utf-8"
                lower.endsWith(".css") -> "text/css; charset=utf-8"
                lower.endsWith(".wasm") -> "application/wasm"
                lower.endsWith(".svg") -> "image/svg+xml"
                lower.endsWith(".png") -> "image/png"
                lower.endsWith(".jpg") || lower.endsWith(".jpeg") -> "image/jpeg"
                lower.endsWith(".webp") -> "image/webp"
                lower.endsWith(".json") || lower.endsWith(".webmanifest") -> "application/json; charset=utf-8"
                lower.endsWith(".gz") || lower.endsWith(".bcmap") || lower.endsWith(".pfb") -> "application/octet-stream"
                lower.endsWith(".ttf") -> "font/ttf"
                lower.endsWith(".pdf") -> "application/pdf"
                else -> "application/octet-stream"
            }
        }
    }

    override fun onDestroy() {
        webView.destroy()
        super.onDestroy()
    }

    companion object {
        private const val LOOPBACK_HOST = "127.0.0.1"
        private val intentLock = Any()
        private var pendingIntentToken: Long = 0L
        private var claimedIntentToken: Long = 0L
        private var pendingPdfUri: Uri? = null
        private var pendingPdfName: String? = null
    }
}

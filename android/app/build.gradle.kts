import java.io.File

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val syncWebAssets by tasks.registering(Sync::class) {
    val webRoot = rootProject.projectDir.parentFile
    into(layout.buildDirectory.dir("generated-web-assets/www"))
    from(webRoot) {
        include(
            "index.html",
            "pdf-reader.html",
            "app.css",
            "app-tools.js",
            "app.js",
            "manifest.webmanifest",
            "sw.js",
            "icons/**",
            "vendor/**"
        )
        exclude("**/*.map", "**/*.md", "**/LICENSE*")
        // Prevent aapt2 from decompressing and stripping ".gz" from tessdata archives.
        rename { name -> if (name.endsWith(".gz")) "$name.raw" else name }
    }
}

android {
    namespace = "app.waraq.reader"
    compileSdk = 35

    defaultConfig {
        applicationId = "app.waraq.reader"
        minSdk = 24
        targetSdk = 35
        versionCode = 7
        versionName = "3.1.0"
    }

    signingConfigs {
        create("release") {
            val keystoreFile = rootProject.file("keystore/waraq-release.jks")
            val pass = System.getenv("WARAQ_KEYSTORE_PASSWORD") ?: "waraq2026release"
            val alias = System.getenv("WARAQ_KEY_ALIAS") ?: "waraq"
            val keyPass = System.getenv("WARAQ_KEY_PASSWORD") ?: pass
            if (keystoreFile.exists()) {
                storeFile = keystoreFile
                storePassword = pass
                keyAlias = alias
                keyPassword = keyPass
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            isShrinkResources = false
            val ksFile = rootProject.file("keystore/waraq-release.jks")
            signingConfig = if (ksFile.exists()) {
                signingConfigs.getByName("release")
            } else {
                signingConfigs.getByName("debug")
            }
        }
        debug {
            isMinifyEnabled = false
        }
    }

    androidResources {
        noCompress += listOf("raw", "gz", "wasm", "bcmap", "pfb", "ttf", "pdf")
    }

    sourceSets["main"].assets.srcDir(layout.buildDirectory.dir("generated-web-assets"))

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

tasks.named("preBuild") {
    dependsOn(syncWebAssets)
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.6.1")
    implementation("androidx.activity:activity-ktx:1.9.3")
}

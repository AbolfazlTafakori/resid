import java.io.StringReader
import java.nio.charset.StandardCharsets
import java.util.Properties

fun loadCleanProperties(file: java.io.File): Properties = Properties().apply {
    if (file.exists()) {
        val text = file.readText(StandardCharsets.UTF_8).removePrefix("\uFEFF")
        load(StringReader(text))
    }
}

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
    alias(libs.plugins.hilt)
    alias(libs.plugins.ksp)
}

val versionProps = loadCleanProperties(rootProject.file("version.properties"))

val keystoreProps = loadCleanProperties(rootProject.file("keystore.properties"))

val resolvedVersionCode: Int =
    (project.findProperty("residVersionCode")?.toString()?.toIntOrNull())
        ?: System.getenv("RESID_VERSION_CODE")?.toIntOrNull()
        ?: versionProps.getProperty("VERSION_CODE")?.toIntOrNull()
        ?: 1

val resolvedVersionName: String =
    (project.findProperty("residVersionName")?.toString())
        ?: System.getenv("RESID_VERSION_NAME")
        ?: versionProps.getProperty("VERSION_NAME")
        ?: "1.0.0"

android {
    namespace = "ir.resid.app"
    compileSdk = 36

    defaultConfig {
        applicationId = "ir.resid.app"
        minSdk = 26
        targetSdk = 35
        versionCode = resolvedVersionCode
        versionName = resolvedVersionName

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }

    signingConfigs {
        create("release") {
            val path = System.getenv("RESID_KEYSTORE_PATH")
                ?: keystoreProps.getProperty("storeFile")
            if (!path.isNullOrBlank()) {
                storeFile = file(path)
                storePassword = System.getenv("RESID_KEYSTORE_PASSWORD")
                    ?: keystoreProps.getProperty("storePassword")
                keyAlias = System.getenv("RESID_KEY_ALIAS")
                    ?: keystoreProps.getProperty("keyAlias")
                keyPassword = System.getenv("RESID_KEY_PASSWORD")
                    ?: keystoreProps.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        debug {
            applicationIdSuffix = ".debug"
            versionNameSuffix = "-debug"
            buildConfigField("boolean", "ALLOW_CLEARTEXT", "true")
            manifestPlaceholders["usesCleartext"] = "true"
        }
        release {
            // Installed phones already use this id. Changing it would install a second app and
            // lose the pairing and permissions, so updates must keep it (and its signing key).
            applicationIdSuffix = ".debug"
            isMinifyEnabled = true
            isShrinkResources = true
            buildConfigField("boolean", "ALLOW_CLEARTEXT", "false")
            manifestPlaceholders["usesCleartext"] = "false"
            val relSigning = signingConfigs.getByName("release")
            if (relSigning.storeFile != null) {
                signingConfig = relSigning
            }
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
        allWarningsAsErrors = true
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }
}

dependencies {
    implementation(project(":core"))
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.lifecycle.runtime.ktx)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.activity.compose)
    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.ui)
    implementation(libs.androidx.ui.graphics)
    implementation(libs.androidx.ui.tooling.preview)
    implementation(libs.androidx.material3)
    implementation(libs.androidx.material.icons.extended)
    implementation(libs.androidx.navigation.compose)

    implementation(libs.hilt.android)
    ksp(libs.hilt.compiler)
    implementation(libs.androidx.hilt.work)
    ksp(libs.androidx.hilt.compiler)
    implementation(libs.androidx.hilt.navigation.compose)

    implementation(libs.room.runtime)
    implementation(libs.room.ktx)
    ksp(libs.room.compiler)

    implementation(libs.work.runtime.ktx)

    implementation(libs.okhttp)
    implementation(libs.okhttp.logging)
    implementation(libs.retrofit)
    implementation(libs.retrofit.kotlinx.serialization)
    implementation(libs.kotlinx.serialization.json)
    implementation(libs.kotlinx.coroutines.android)

    testImplementation(libs.junit)
    debugImplementation(libs.androidx.ui.tooling)
}

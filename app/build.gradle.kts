plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.google.services)
    alias(libs.plugins.firebase.crashlytics)
}

android {
    namespace = "br.com.rodorush.noazul"
    compileSdk = 37

    defaultConfig {
        applicationId = "br.com.rodorush.noazul"
        minSdk = 28
        targetSdk = 35
        versionCode = 1
        versionName = "0.1.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }
}

// Os testes leem a planilha real, fora do git, e os casos divididos com a página web: sem estas entradas, o
// Gradle daria o teste como em dia depois de um deles mudar.
tasks.withType<Test>().configureEach {
    inputs.files(rootProject.file("dados-reais/planilha.json"))
        .withPropertyName("planilhaReal")
        .withPathSensitivity(PathSensitivity.NONE)
    inputs.dir(rootProject.file("casos"))
        .withPropertyName("casos")
        .withPathSensitivity(PathSensitivity.RELATIVE)
}

dependencies {
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.activity.compose)
    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.ui)
    implementation(libs.androidx.ui.graphics)
    implementation(libs.androidx.ui.tooling.preview)
    implementation(libs.androidx.material3)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    debugImplementation(libs.androidx.ui.tooling)

    implementation(libs.androidx.credentials)
    implementation(libs.androidx.credentials.play.services.auth)
    implementation(libs.googleid)

    implementation(platform(libs.firebase.bom))
    implementation(libs.firebase.auth)
    implementation(libs.firebase.firestore)
    implementation(libs.kotlinx.coroutines.play.services)

    implementation(libs.koin.android)
    implementation(libs.koin.androidx.compose)
    implementation(libs.customlogs)

    testImplementation(libs.junit)
    testImplementation(libs.kotlinx.coroutines.test)
    // O org.json do android.jar é stub no teste unitário: o teste com a planilha real lê o JSON com este.
    testImplementation(libs.org.json)
}

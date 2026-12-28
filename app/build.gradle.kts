plugins { id("com.android.application") version "8.7.3" }

android {
    namespace = "com.mytravels.app"
    compileSdk = 34
    defaultConfig {
        applicationId = "com.mytravels.app"
        minSdk = 26
        targetSdk = 34
        versionCode = 5
        versionName = "0.5"
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_1_8
        targetCompatibility = JavaVersion.VERSION_1_8
    }
}

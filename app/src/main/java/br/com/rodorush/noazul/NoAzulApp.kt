package br.com.rodorush.noazul

import android.app.Application
import br.com.rodorush.customlogs.CrashlyticsTree
import br.com.rodorush.customlogs.DebugTree
import br.com.rodorush.customlogs.Log
import br.com.rodorush.noazul.di.appModule
import org.koin.android.ext.koin.androidContext
import org.koin.core.context.startKoin

class NoAzulApp : Application() {

    override fun onCreate() {
        super.onCreate()
        Log.plant(if (BuildConfig.DEBUG) DebugTree() else CrashlyticsTree())
        startKoin {
            androidContext(this@NoAzulApp)
            modules(appModule)
        }
    }
}

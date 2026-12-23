package ir.resid.app.di

import android.content.Context
import androidx.room.Room
import androidx.room.migration.Migration
import androidx.sqlite.db.SupportSQLiteDatabase
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.android.qualifiers.ApplicationContext
import dagger.hilt.components.SingletonComponent
import ir.resid.app.data.db.AllowedPackageDao
import ir.resid.app.data.db.AllowedSmsSenderDao
import ir.resid.app.data.db.DeviceConfigDao
import ir.resid.app.data.db.EventLogDao
import ir.resid.app.data.db.PendingMessageDao
import ir.resid.app.data.db.ReportShopDao
import ir.resid.app.data.db.ResidDatabase
import ir.resid.app.data.db.SeenSmsSenderDao
import javax.inject.Singleton

private val MIGRATION_1_2 = object : Migration(1, 2) {
    override fun migrate(db: SupportSQLiteDatabase) {
        db.execSQL("ALTER TABLE device_config ADD COLUMN watched_sim_slot INTEGER NOT NULL DEFAULT -1")
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS event_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
                ts_ms INTEGER NOT NULL,
                level TEXT NOT NULL,
                category TEXT NOT NULL,
                message TEXT NOT NULL,
                detail TEXT
            )
            """.trimIndent(),
        )
    }
}

private val MIGRATION_2_3 = object : Migration(2, 3) {
    override fun migrate(db: SupportSQLiteDatabase) {
        db.execSQL("ALTER TABLE device_config ADD COLUMN dev_override_enabled INTEGER NOT NULL DEFAULT 0")
        db.execSQL("ALTER TABLE device_config ADD COLUMN dev_override_code TEXT")
    }
}

private val MIGRATION_3_4 = object : Migration(3, 4) {
    override fun migrate(db: SupportSQLiteDatabase) {
        db.execSQL("ALTER TABLE device_config ADD COLUMN restrict_sms_to_selected INTEGER NOT NULL DEFAULT 1")
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS allowed_sms_senders (
                normalized_key TEXT PRIMARY KEY NOT NULL,
                display_name TEXT NOT NULL,
                sender_pattern TEXT NOT NULL,
                added_at_ms INTEGER NOT NULL
            )
            """.trimIndent(),
        )
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS seen_sms_senders (
                sender TEXT PRIMARY KEY NOT NULL,
                last_seen_ms INTEGER NOT NULL,
                blocked_count INTEGER NOT NULL
            )
            """.trimIndent(),
        )
    }
}

private val MIGRATION_4_5 = object : Migration(4, 5) {
    override fun migrate(db: SupportSQLiteDatabase) {
        db.execSQL("ALTER TABLE pending_messages ADD COLUMN match_status TEXT")
        db.execSQL("ALTER TABLE pending_messages ADD COLUMN failure_reason TEXT")
        db.execSQL("ALTER TABLE pending_messages ADD COLUMN transaction_kind TEXT")
    }
}

private val MIGRATION_5_6 = object : Migration(5, 6) {
    override fun migrate(db: SupportSQLiteDatabase) {
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS report_shops (
                merchant_id TEXT PRIMARY KEY NOT NULL,
                name TEXT NOT NULL,
                base_url TEXT NOT NULL,
                token TEXT NOT NULL,
                added_at_ms INTEGER NOT NULL
            )
            """.trimIndent(),
        )
    }
}

@Module
@InstallIn(SingletonComponent::class)
object DatabaseModule {
    @Provides
    @Singleton
    fun provideDatabase(@ApplicationContext context: Context): ResidDatabase {
        return Room.databaseBuilder(
            context,
            ResidDatabase::class.java,
            "resid_relay.db",
        )
            .addMigrations(MIGRATION_1_2, MIGRATION_2_3, MIGRATION_3_4, MIGRATION_4_5, MIGRATION_5_6)
            .build()
    }

    @Provides
    fun providePendingMessageDao(db: ResidDatabase): PendingMessageDao = db.pendingMessageDao()

    @Provides
    fun provideDeviceConfigDao(db: ResidDatabase): DeviceConfigDao = db.deviceConfigDao()

    @Provides
    fun provideAllowedPackageDao(db: ResidDatabase): AllowedPackageDao = db.allowedPackageDao()

    @Provides
    fun provideAllowedSmsSenderDao(db: ResidDatabase): AllowedSmsSenderDao = db.allowedSmsSenderDao()

    @Provides
    fun provideSeenSmsSenderDao(db: ResidDatabase): SeenSmsSenderDao = db.seenSmsSenderDao()

    @Provides
    fun provideEventLogDao(db: ResidDatabase): EventLogDao = db.eventLogDao()

    @Provides
    fun provideReportShopDao(db: ResidDatabase): ReportShopDao = db.reportShopDao()
}

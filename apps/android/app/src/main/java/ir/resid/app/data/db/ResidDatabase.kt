package ir.resid.app.data.db

import androidx.room.Database
import androidx.room.RoomDatabase

@Database(
    entities = [
        PendingMessageEntity::class,
        DeviceConfigEntity::class,
        AllowedPackageEntity::class,
        AllowedSmsSenderEntity::class,
        SeenSmsSenderEntity::class,
        EventLogEntity::class,
        ReportShopEntity::class,
    ],
    version = 6,
    exportSchema = false,
)
abstract class ResidDatabase : RoomDatabase() {
    abstract fun pendingMessageDao(): PendingMessageDao
    abstract fun deviceConfigDao(): DeviceConfigDao
    abstract fun allowedPackageDao(): AllowedPackageDao
    abstract fun allowedSmsSenderDao(): AllowedSmsSenderDao
    abstract fun seenSmsSenderDao(): SeenSmsSenderDao
    abstract fun eventLogDao(): EventLogDao
    abstract fun reportShopDao(): ReportShopDao
}

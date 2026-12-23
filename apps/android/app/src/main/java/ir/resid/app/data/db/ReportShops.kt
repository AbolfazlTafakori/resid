package ir.resid.app.data.db

import androidx.room.ColumnInfo
import androidx.room.Dao
import androidx.room.Entity
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.PrimaryKey
import androidx.room.Query
import kotlinx.coroutines.flow.Flow

/** A shop whose sales this phone may read. It has nothing to do with relaying messages. */
@Entity(tableName = "report_shops")
data class ReportShopEntity(
    @PrimaryKey
    @ColumnInfo(name = "merchant_id")
    val merchantId: String,

    @ColumnInfo(name = "name")
    val name: String,

    @ColumnInfo(name = "base_url")
    val baseUrl: String,

    @ColumnInfo(name = "token")
    val token: String,

    @ColumnInfo(name = "added_at_ms")
    val addedAtMs: Long = System.currentTimeMillis(),
)

@Dao
interface ReportShopDao {
    @Query("SELECT * FROM report_shops ORDER BY added_at_ms ASC")
    fun observeAll(): Flow<List<ReportShopEntity>>

    @Query("SELECT * FROM report_shops ORDER BY added_at_ms ASC LIMIT 1")
    suspend fun first(): ReportShopEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun save(shop: ReportShopEntity)

    @Query("DELETE FROM report_shops WHERE merchant_id = :merchantId")
    suspend fun delete(merchantId: String)
}

package com.lumaroom.data

import android.content.Context
import androidx.room.Dao
import androidx.room.Database
import androidx.room.Delete
import androidx.room.Entity
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.Room
import androidx.room.RoomDatabase
import kotlinx.coroutines.flow.Flow

@Entity(tableName = "room_audits")
data class RoomAuditEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0L,
    val name: String,
    val presetName: String,
    val lengthMeters: Float,
    val widthMeters: Float,
    val areaSqMeters: Float,
    val measuredKelvin: Int,
    val spot1Lux: Int,
    val spot2Lux: Int,
    val spot3Lux: Int,
    val spot4Lux: Int,
    val spot5Lux: Int,
    val averageLux: Int,
    val previousAverageLux: Int? = null,
    val updatedAtEpochMs: Long = System.currentTimeMillis()
) {
    fun spotList(): List<Int> = listOf(spot1Lux, spot2Lux, spot3Lux, spot4Lux, spot5Lux)
}

@Dao
interface RoomAuditDao {
    @Query("SELECT * FROM room_audits ORDER BY updatedAtEpochMs DESC")
    fun observeAll(): Flow<List<RoomAuditEntity>>

    @Query("SELECT COUNT(*) FROM room_audits")
    suspend fun count(): Int

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(audit: RoomAuditEntity): Long

    @Delete
    suspend fun delete(audit: RoomAuditEntity)
}

@Database(entities = [RoomAuditEntity::class], version = 1, exportSchema = false)
abstract class LumaRoomDatabase : RoomDatabase() {
    abstract fun roomAuditDao(): RoomAuditDao

    companion object {
        @Volatile
        private var instance: LumaRoomDatabase? = null

        fun getInstance(context: Context): LumaRoomDatabase =
            instance ?: synchronized(this) {
                instance ?: Room.databaseBuilder(
                    context.applicationContext,
                    LumaRoomDatabase::class.java,
                    "lumaroom_offline.db"
                ).build().also { instance = it }
            }
    }
}

class LocalPrefsStore(context: Context) {
    private val prefs = context.getSharedPreferences("lumaroom_prefs", Context.MODE_PRIVATE)

    var luxCalibrationMultiplier: Float
        get() = prefs.getFloat("lux_multiplier", 1.0f).coerceIn(0.5f, 1.5f)
        set(value) = prefs.edit().putFloat("lux_multiplier", value.coerceIn(0.5f, 1.5f)).apply()

    var kelvinCalibrationOffset: Int
        get() = prefs.getInt("kelvin_offset", 0).coerceIn(-600, 600)
        set(value) = prefs.edit().putInt("kelvin_offset", value.coerceIn(-600, 600)).apply()

    var isProUnlocked: Boolean
        get() = prefs.getBoolean("pro_unlocked", false)
        set(value) = prefs.edit().putBoolean("pro_unlocked", value).apply()

    var hasCompletedOnboarding: Boolean
        get() = prefs.getBoolean("onboarding_completed", false)
        set(value) = prefs.edit().putBoolean("onboarding_completed", value).apply()

    var useImperialUnits: Boolean
        get() = prefs.getBoolean("use_imperial_units", true)
        set(value) = prefs.edit().putBoolean("use_imperial_units", value).apply()

    var tariffRatePerKwh: Float
        get() = prefs.getFloat("tariff_rate_per_kwh", 0.16f).coerceIn(0.01f, 2.0f)
        set(value) = prefs.edit().putFloat("tariff_rate_per_kwh", value.coerceIn(0.01f, 2.0f)).apply()

    var tariffHoursPerDay: Int
        get() = prefs.getInt("tariff_hours_per_day", 4).coerceIn(1, 24)
        set(value) = prefs.edit().putInt("tariff_hours_per_day", value.coerceIn(1, 24)).apply()

    var tariffCurrencySymbol: String
        get() = prefs.getString("tariff_currency_symbol", "$") ?: "$"
        set(value) = prefs.edit().putString("tariff_currency_symbol", value).apply()
}

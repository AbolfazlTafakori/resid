# Keep Retrofit & Kotlinx Serialization models & service interfaces
-keepattributes *Annotation*, InnerClasses, Signature, Exceptions
-dontnote kotlinx.serialization.AnnotationsKt
-dontnote okhttp3.**
-dontnote retrofit2.**

-keep class ir.resid.app.data.net.** { *; }
-keepclassmembers class ir.resid.app.data.net.** { *; }

# Keep kotlinx.serialization companions & serializers
-if @kotlinx.serialization.Serializable class **
-keepclassmembers class <1> {
    static <1>$Companion Companion;
}
-keepclassmembers class *$$serializer {
    *;
}

# Explicit keep rules for HMAC-SHA256 / SHA-256 crypto path
-keep class ir.resid.app.data.net.CryptoUtils { *; }
-keep class ir.resid.app.data.net.HmacInterceptor { *; }
-keep class javax.crypto.** { *; }
-keep class java.security.MessageDigest { *; }

# Keep Room entities & DAOs & Hilt Workers
-keep class * extends androidx.room.RoomDatabase
-keep @androidx.room.Entity class * { *; }
-keep @androidx.room.Dao interface * { *; }
-keep class ir.resid.app.sync.** { *; }
-keep class ir.resid.app.service.** { *; }

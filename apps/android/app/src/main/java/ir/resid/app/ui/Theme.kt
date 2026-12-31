package ir.resid.app.ui

import android.os.Build
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.dynamicDarkColorScheme
import androidx.compose.material3.dynamicLightColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import ir.tazhadpay.core.theme.VazirmatnFontFamily

@Immutable
data class ResidSemanticColors(
    val success: Color,
    val successContainer: Color,
    val onSuccessContainer: Color,
    val successBorder: Color,
    val warning: Color,
    val warningContainer: Color,
    val onWarningContainer: Color,
    val warningBorder: Color,
    val danger: Color,
    val dangerContainer: Color,
    val onDangerContainer: Color,
    val dangerBorder: Color,
    val info: Color,
    val infoContainer: Color,
    val onInfoContainer: Color,
    val infoBorder: Color,
)

private val LightSemanticColors = ResidSemanticColors(
    success = Color(0xFF16A34A),
    successContainer = Color(0xFFECFDF3),
    onSuccessContainer = Color(0xFF14532D),
    successBorder = Color(0xFFBBF7D0),
    warning = Color(0xFFF59E0B),
    warningContainer = Color(0xFFFFFBEB),
    onWarningContainer = Color(0xFF78350F),
    warningBorder = Color(0xFFFDE68A),
    danger = Color(0xFFDC2626),
    dangerContainer = Color(0xFFFEF2F2),
    onDangerContainer = Color(0xFF7F1D1D),
    dangerBorder = Color(0xFFFECACA),
    info = Color(0xFF0A63FF),
    infoContainer = Color(0xFFEFF5FF),
    onInfoContainer = Color(0xFF0B2A78),
    infoBorder = Color(0xFFBFDBFE),
)

private val DarkSemanticColors = ResidSemanticColors(
    success = Color(0xFF22C55E),
    successContainer = Color(0xFF0B291B),
    onSuccessContainer = Color(0xFFBBF7D0),
    successBorder = Color(0xFF166534),
    warning = Color(0xFFFBBF24),
    warningContainer = Color(0xFF2E2009),
    onWarningContainer = Color(0xFFFDE68A),
    warningBorder = Color(0xFF92400E),
    danger = Color(0xFFF87171),
    dangerContainer = Color(0xFF311018),
    onDangerContainer = Color(0xFFFECACA),
    dangerBorder = Color(0xFF7F1D1D),
    info = Color(0xFF16A3FF),
    infoContainer = Color(0xFF0F2958),
    onInfoContainer = Color(0xFFDBEAFE),
    infoBorder = Color(0xFF1D4ED8),
)

val LocalResidColors = staticCompositionLocalOf { LightSemanticColors }

object ResidTheme {
    val colors: ResidSemanticColors
        @Composable get() = LocalResidColors.current
}

private val LightColors = lightColorScheme(
    primary = Color(0xFF0A63FF),
    onPrimary = Color.White,
    primaryContainer = Color(0xFFE6EEFF),
    onPrimaryContainer = Color(0xFF0B2A78),
    secondary = Color(0xFF0B2A78),
    onSecondary = Color.White,
    secondaryContainer = Color(0xFFE8EEF9),
    onSecondaryContainer = Color(0xFF0F172A),
    tertiary = Color(0xFF16A3FF),
    onTertiary = Color.White,
    tertiaryContainer = Color(0xFFE0F2FE),
    onTertiaryContainer = Color(0xFF075985),
    background = Color(0xFFF6F8FC),
    onBackground = Color(0xFF0F172A),
    surface = Color(0xFFFFFFFF),
    onSurface = Color(0xFF0F172A),
    surfaceVariant = Color(0xFFEEF3FA),
    onSurfaceVariant = Color(0xFF475569),
    surfaceContainerLowest = Color(0xFFFFFFFF),
    surfaceContainerLow = Color(0xFFF8FAFE),
    surfaceContainer = Color(0xFFF0F4FB),
    surfaceContainerHigh = Color(0xFFE6ECF7),
    surfaceContainerHighest = Color(0xFFDCE4F2),
    outline = Color(0xFFC7D3E6),
    outlineVariant = Color(0xFFE1E8F4),
    error = Color(0xFFDC2626),
    onError = Color.White,
    errorContainer = Color(0xFFFEF2F2),
    onErrorContainer = Color(0xFF7F1D1D),
)

private val DarkColors = darkColorScheme(
    primary = Color(0xFF3B82FF),
    onPrimary = Color.White,
    primaryContainer = Color(0xFF0F2958),
    onPrimaryContainer = Color(0xFFDBEAFE),
    secondary = Color(0xFF16A3FF),
    onSecondary = Color(0xFF051329),
    secondaryContainer = Color(0xFF132447),
    onSecondaryContainer = Color(0xFFE2ECFF),
    tertiary = Color(0xFF16A3FF),
    onTertiary = Color(0xFF051329),
    tertiaryContainer = Color(0xFF0D2F59),
    onTertiaryContainer = Color(0xFFBAE6FD),
    background = Color(0xFF07142F),
    onBackground = Color(0xFFF1F5FB),
    surface = Color(0xFF0D1D3E),
    onSurface = Color(0xFFF1F5FB),
    surfaceVariant = Color(0xFF162952),
    onSurfaceVariant = Color(0xFFA7B6CF),
    surfaceContainerLowest = Color(0xFF061026),
    surfaceContainerLow = Color(0xFF0A1734),
    surfaceContainer = Color(0xFF122349),
    surfaceContainerHigh = Color(0xFF192D5B),
    surfaceContainerHighest = Color(0xFF21386D),
    outline = Color(0xFF2F477A),
    outlineVariant = Color(0xFF1B2E59),
    error = Color(0xFFF87171),
    onError = Color(0xFF450A0A),
    errorContainer = Color(0xFF311018),
    onErrorContainer = Color(0xFFFECACA),
)

private val ResidTypography = Typography(
    headlineLarge = TextStyle(
        fontFamily = VazirmatnFontFamily,
        fontSize = 28.sp,
        lineHeight = 36.sp,
        fontWeight = FontWeight.ExtraBold,
        fontFeatureSettings = "tnum",
    ),
    headlineMedium = TextStyle(
        fontFamily = VazirmatnFontFamily,
        fontSize = 24.sp,
        lineHeight = 32.sp,
        fontWeight = FontWeight.ExtraBold,
        fontFeatureSettings = "tnum",
    ),
    headlineSmall = TextStyle(
        fontFamily = VazirmatnFontFamily,
        fontSize = 20.sp,
        lineHeight = 28.sp,
        fontWeight = FontWeight.Bold,
        fontFeatureSettings = "tnum",
    ),
    titleLarge = TextStyle(
        fontFamily = VazirmatnFontFamily,
        fontSize = 18.sp,
        lineHeight = 26.sp,
        fontWeight = FontWeight.Bold,
    ),
    titleMedium = TextStyle(
        fontFamily = VazirmatnFontFamily,
        fontSize = 16.sp,
        lineHeight = 24.sp,
        fontWeight = FontWeight.Bold,
    ),
    titleSmall = TextStyle(
        fontFamily = VazirmatnFontFamily,
        fontSize = 14.sp,
        lineHeight = 20.sp,
        fontWeight = FontWeight.SemiBold,
    ),
    bodyLarge = TextStyle(
        fontFamily = VazirmatnFontFamily,
        fontSize = 15.sp,
        lineHeight = 23.sp,
        fontWeight = FontWeight.Normal,
    ),
    bodyMedium = TextStyle(
        fontFamily = VazirmatnFontFamily,
        fontSize = 14.sp,
        lineHeight = 21.sp,
        fontWeight = FontWeight.Normal,
    ),
    bodySmall = TextStyle(
        fontFamily = VazirmatnFontFamily,
        fontSize = 12.sp,
        lineHeight = 18.sp,
        fontWeight = FontWeight.Normal,
    ),
    labelLarge = TextStyle(
        fontFamily = VazirmatnFontFamily,
        fontSize = 13.sp,
        lineHeight = 18.sp,
        fontWeight = FontWeight.SemiBold,
        fontFeatureSettings = "tnum",
    ),
    labelMedium = TextStyle(
        fontFamily = VazirmatnFontFamily,
        fontSize = 12.sp,
        lineHeight = 16.sp,
        fontWeight = FontWeight.SemiBold,
        fontFeatureSettings = "tnum",
    ),
    labelSmall = TextStyle(
        fontFamily = VazirmatnFontFamily,
        fontSize = 11.sp,
        lineHeight = 15.sp,
        fontWeight = FontWeight.Medium,
        fontFeatureSettings = "tnum",
    ),
)

private val ResidShapes = Shapes(
    extraSmall = RoundedCornerShape(8.dp),
    small = RoundedCornerShape(12.dp),
    medium = RoundedCornerShape(16.dp),
    large = RoundedCornerShape(20.dp),
    extraLarge = RoundedCornerShape(26.dp),
)

@Composable
fun ResidRelayTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    dynamicColor: Boolean = false,
    content: @Composable () -> Unit,
) {
    val context = LocalContext.current
    val colorScheme = when {
        dynamicColor && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S -> {
            if (darkTheme) dynamicDarkColorScheme(context) else dynamicLightColorScheme(context)
        }
        darkTheme -> DarkColors
        else -> LightColors
    }
    val semanticColors = if (darkTheme) DarkSemanticColors else LightSemanticColors

    CompositionLocalProvider(LocalResidColors provides semanticColors) {
        MaterialTheme(
            colorScheme = colorScheme,
            typography = ResidTypography,
            shapes = ResidShapes,
            content = content,
        )
    }
}

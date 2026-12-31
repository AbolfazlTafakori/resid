package ir.tazhadpay.core.theme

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
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import ir.tazhadpay.core.R

object TazhadPalette {
    val BrandBlue = Color(0xFF0B6BFF)
    val BrandBluePressed = Color(0xFF0755D6)
    val BrightBlue = Color(0xFF16A3FF)
    val SoftBlueTint = Color(0xFFEAF2FF)
    val Info = Color(0xFF2563EB)

    val DarkNavy = Color(0xFF101828)
    val PrimaryText = Color(0xFF172033)
    val SecondaryText = Color(0xFF475569)
    val MutedText = Color(0xFF64748B)

    val AppBackground = Color(0xFFF6F8FC)
    val Surface = Color(0xFFFFFFFF)
    val SurfaceMuted = Color(0xFFEEF3FA)
    val Border = Color(0xFFD9E2F0)
    val BorderStrong = Color(0xFFC2CEE2)

    val DarkBackground = Color(0xFF0B1220)
    val DarkSurface = Color(0xFF111C31)
    val DarkSurfaceElevated = Color(0xFF16233D)
    val DarkSurfaceMuted = Color(0xFF1C2D4D)
    val DarkText = Color(0xFFF8FAFC)
    val DarkTextSecondary = Color(0xFFB7C4D8)
    val DarkMutedText = Color(0xFF8EA0BA)
    val DarkBorder = Color(0xFF263A5E)

    val Success = Color(0xFF16A34A)
    val Warning = Color(0xFFF59E0B)
    val Danger = Color(0xFFDC2626)

    // Preserved aliases for sibling module compatibility
    val DeepNavy = DarkNavy
    val PrimaryBlue = BrandBlue
    val SkyTint = SoftBlueTint
    val BackgroundLight = AppBackground
    val SurfaceLight = Surface
    val SurfaceMutedLight = SurfaceMuted
    val MainText = PrimaryText
    val TertiaryText = MutedText
    val BorderLight = Border
    val BorderStrongLight = BorderStrong
}

object TazhadSpacing {
    val xs = 4.dp
    val sm = 8.dp
    val smMd = 12.dp
    val md = 16.dp
    val lg = 24.dp
    val xl = 32.dp

    val screenHorizontal = 16.dp
    val mainSectionSpacing = 24.dp
    val smallSectionSpacing = 12.dp
    val cardPadding = 16.dp

    val appBarHeight = 64.dp
    val buttonHeight = 48.dp
    val inputHeight = 52.dp
    val iconButtonSize = 44.dp
    val touchTargetMin = 48.dp

    val iconSm = 20.dp
    val iconMd = 24.dp
    val logoAppBar = 28.dp

    val cardRadius = 16.dp
    val inputRadius = 12.dp
    val buttonRadius = 14.dp
    val badgeRadius = 8.dp
    val sheetRadius = 20.dp
    val borderWidth = 1.dp

    val maxReadableContentWidth = 840.dp
}

enum class TazhadWidthClass {
    NARROW,    // < 400dp (covers 360dp and 390dp portrait phones)
    STANDARD,  // 400dp..599dp (covers 430dp large phones)
    EXPANDED,  // >= 600dp (tablets & foldables)
}

@Composable
fun rememberTazhadWidthClass(): TazhadWidthClass {
    val widthDp: Dp = LocalConfiguration.current.screenWidthDp.dp
    return when {
        widthDp < 400.dp -> TazhadWidthClass.NARROW
        widthDp < 600.dp -> TazhadWidthClass.STANDARD
        else -> TazhadWidthClass.EXPANDED
    }
}

@Immutable
data class TazhadSemanticColors(
    val isDark: Boolean,
    val brandNavy: Color,
    val primaryBlue: Color,
    val brightBlue: Color,
    val actionBlue: Color,
    val actionBluePressed: Color,
    val navSelectedPill: Color,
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
    val subtleBorder: Color,
    val mutedText: Color,
)

private val LightSemanticColors = TazhadSemanticColors(
    isDark = false,
    brandNavy = TazhadPalette.DarkNavy,
    primaryBlue = TazhadPalette.BrandBlue,
    brightBlue = TazhadPalette.BrightBlue,
    actionBlue = TazhadPalette.BrandBlue,
    actionBluePressed = TazhadPalette.BrandBluePressed,
    navSelectedPill = TazhadPalette.SoftBlueTint,
    success = TazhadPalette.Success,
    successContainer = Color(0xFFECFDF3),
    onSuccessContainer = Color(0xFF14532D),
    successBorder = Color(0xFFBBF7D0),
    warning = TazhadPalette.Warning,
    warningContainer = Color(0xFFFFFBEB),
    onWarningContainer = Color(0xFF78350F),
    warningBorder = Color(0xFFFDE68A),
    danger = TazhadPalette.Danger,
    dangerContainer = Color(0xFFFEF2F2),
    onDangerContainer = Color(0xFF7F1D1D),
    dangerBorder = Color(0xFFFECACA),
    info = TazhadPalette.Info,
    infoContainer = Color(0xFFEAF2FF),
    onInfoContainer = Color(0xFF102A5E),
    infoBorder = Color(0xFFC4DAFF),
    subtleBorder = TazhadPalette.Border,
    mutedText = TazhadPalette.MutedText,
)

private val DarkSemanticColors = TazhadSemanticColors(
    isDark = true,
    brandNavy = TazhadPalette.DarkText,
    primaryBlue = Color(0xFF5B9EFF),
    brightBlue = TazhadPalette.BrightBlue,
    actionBlue = TazhadPalette.BrandBlue,
    actionBluePressed = TazhadPalette.BrandBluePressed,
    navSelectedPill = Color(0xFF163268),
    success = Color(0xFF4ADE80),
    successContainer = Color(0xFF0A2E1E),
    onSuccessContainer = Color(0xFFBBF7D0),
    successBorder = Color(0xFF166534),
    warning = Color(0xFFFBBF24),
    warningContainer = Color(0xFF2B1C06),
    onWarningContainer = Color(0xFFFDE68A),
    warningBorder = Color(0xFF854D0E),
    danger = Color(0xFFF87171),
    dangerContainer = Color(0xFF340D11),
    onDangerContainer = Color(0xFFFECACA),
    dangerBorder = Color(0xFF991B1B),
    info = Color(0xFF60A5FA),
    infoContainer = Color(0xFF102A5C),
    onInfoContainer = Color(0xFFDBEAFE),
    infoBorder = Color(0xFF1E40AF),
    subtleBorder = TazhadPalette.DarkBorder,
    mutedText = TazhadPalette.DarkMutedText,
)

val LocalTazhadColors = staticCompositionLocalOf { LightSemanticColors }

object TazhadTheme {
    val colors: TazhadSemanticColors
        @Composable get() = LocalTazhadColors.current
}

val VazirmatnFontFamily = FontFamily(
    Font(R.font.vazirmatn_regular, FontWeight.Normal),
    Font(R.font.vazirmatn_medium, FontWeight.Medium),
    Font(R.font.vazirmatn_semibold, FontWeight.SemiBold),
    Font(R.font.vazirmatn_bold, FontWeight.Bold),
    Font(R.font.vazirmatn_extrabold, FontWeight.ExtraBold),
)

/**
 * Exact centralized typography helpers matching the approved Persian type scale:
 * Screen title 22sp · Section title 17sp · Card title 15sp · Body 14sp · Supporting 12sp
 * Numeric KPI <= 22sp · Button 14sp Medium · Navigation 11sp Medium · Field label 13sp Medium · Field text 14sp
 */
object TazhadTextTokens {
    val screenTitle: TextStyle
        @Composable get() = MaterialTheme.typography.headlineMedium
    val sectionTitle: TextStyle
        @Composable get() = MaterialTheme.typography.titleLarge
    val cardTitle: TextStyle
        @Composable get() = MaterialTheme.typography.titleMedium
    val body: TextStyle
        @Composable get() = MaterialTheme.typography.bodyMedium
    val supporting: TextStyle
        @Composable get() = MaterialTheme.typography.bodySmall
    val numericKpi: TextStyle
        @Composable get() = MaterialTheme.typography.headlineSmall
    val buttonLabel: TextStyle
        @Composable get() = MaterialTheme.typography.labelLarge
    val navigationLabel: TextStyle
        @Composable get() = MaterialTheme.typography.labelSmall
    val fieldLabel: TextStyle = TextStyle(
        fontFamily = VazirmatnFontFamily,
        fontSize = 13.sp,
        lineHeight = 19.sp,
        fontWeight = FontWeight.Medium,
    )
    val fieldText: TextStyle = TextStyle(
        fontFamily = VazirmatnFontFamily,
        fontSize = 14.sp,
        lineHeight = 20.sp,
        fontWeight = FontWeight.Normal,
    )
}

private val TazhadLightColorScheme = lightColorScheme(
    primary = TazhadPalette.BrandBlue,
    onPrimary = Color.White,
    primaryContainer = TazhadPalette.SoftBlueTint,
    onPrimaryContainer = TazhadPalette.DarkNavy,
    secondary = TazhadPalette.DarkNavy,
    onSecondary = Color.White,
    secondaryContainer = Color(0xFFE7EDF8),
    onSecondaryContainer = TazhadPalette.PrimaryText,
    tertiary = TazhadPalette.Info,
    onTertiary = Color.White,
    tertiaryContainer = Color(0xFFE6F0FF),
    onTertiaryContainer = TazhadPalette.DarkNavy,
    background = TazhadPalette.AppBackground,
    onBackground = TazhadPalette.PrimaryText,
    surface = TazhadPalette.Surface,
    onSurface = TazhadPalette.PrimaryText,
    surfaceVariant = TazhadPalette.SurfaceMuted,
    onSurfaceVariant = TazhadPalette.SecondaryText,
    surfaceContainerLowest = Color.White,
    surfaceContainerLow = Color(0xFFF9FBFE),
    surfaceContainer = TazhadPalette.SurfaceMuted,
    surfaceContainerHigh = Color(0xFFE6EDF7),
    surfaceContainerHighest = Color(0xFFD9E3F1),
    outline = TazhadPalette.BorderStrong,
    outlineVariant = TazhadPalette.Border,
    error = TazhadPalette.Danger,
    onError = Color.White,
    errorContainer = Color(0xFFFEE2E2),
    onErrorContainer = Color(0xFF7F1D1D),
)

private val TazhadDarkColorScheme = darkColorScheme(
    primary = Color(0xFF5B9EFF),
    onPrimary = Color(0xFF061224),
    primaryContainer = Color(0xFF163268),
    onPrimaryContainer = Color(0xFFDBEAFE),
    secondary = Color(0xFF93C5FD),
    onSecondary = TazhadPalette.DarkBackground,
    secondaryContainer = Color(0xFF192847),
    onSecondaryContainer = TazhadPalette.DarkText,
    tertiary = TazhadPalette.BrightBlue,
    onTertiary = TazhadPalette.DarkBackground,
    tertiaryContainer = Color(0xFF0E345A),
    onTertiaryContainer = Color(0xFFBAE6FD),
    background = TazhadPalette.DarkBackground,
    onBackground = TazhadPalette.DarkText,
    surface = TazhadPalette.DarkSurface,
    onSurface = TazhadPalette.DarkText,
    surfaceVariant = TazhadPalette.DarkSurfaceMuted,
    onSurfaceVariant = TazhadPalette.DarkTextSecondary,
    surfaceContainerLowest = Color(0xFF070D19),
    surfaceContainerLow = Color(0xFF0E1628),
    surfaceContainer = TazhadPalette.DarkSurfaceElevated,
    surfaceContainerHigh = TazhadPalette.DarkSurfaceMuted,
    surfaceContainerHighest = Color(0xFF23365A),
    outline = Color(0xFF344A73),
    outlineVariant = TazhadPalette.DarkBorder,
    error = Color(0xFFF87171),
    onError = Color(0xFF450A0A),
    errorContainer = Color(0xFF450A0A),
    onErrorContainer = Color(0xFFFECACA),
)

/**
 * Strict TazhadPAY Persian Type Scale:
 * Display 28sp (max 1 per screen) · Page title 22sp · Section title 17sp
 * Card title 15sp · Body 14sp · Secondary text 12sp
 * Numeric KPI 21sp (<= 22sp max) · Button 14sp Medium · Navigation 11sp Medium
 */
private val TazhadTypography = Typography(
    displayLarge = TextStyle(
        fontFamily = VazirmatnFontFamily,
        fontSize = 28.sp,
        lineHeight = 38.sp,
        fontWeight = FontWeight.ExtraBold,
        fontFeatureSettings = "tnum",
    ),
    headlineLarge = TextStyle(
        fontFamily = VazirmatnFontFamily,
        fontSize = 22.sp,
        lineHeight = 30.sp,
        fontWeight = FontWeight.Bold,
        fontFeatureSettings = "tnum",
    ),
    headlineMedium = TextStyle(
        fontFamily = VazirmatnFontFamily,
        fontSize = 22.sp,
        lineHeight = 30.sp,
        fontWeight = FontWeight.Bold,
        fontFeatureSettings = "tnum",
    ),
    headlineSmall = TextStyle(
        fontFamily = VazirmatnFontFamily,
        fontSize = 21.sp,
        lineHeight = 28.sp,
        fontWeight = FontWeight.ExtraBold,
        fontFeatureSettings = "tnum",
    ),
    titleLarge = TextStyle(
        fontFamily = VazirmatnFontFamily,
        fontSize = 17.sp,
        lineHeight = 25.sp,
        fontWeight = FontWeight.Bold,
    ),
    titleMedium = TextStyle(
        fontFamily = VazirmatnFontFamily,
        fontSize = 15.sp,
        lineHeight = 22.sp,
        fontWeight = FontWeight.SemiBold,
    ),
    titleSmall = TextStyle(
        fontFamily = VazirmatnFontFamily,
        fontSize = 14.sp,
        lineHeight = 20.sp,
        fontWeight = FontWeight.SemiBold,
    ),
    bodyLarge = TextStyle(
        fontFamily = VazirmatnFontFamily,
        fontSize = 14.sp,
        lineHeight = 22.sp,
        fontWeight = FontWeight.Normal,
    ),
    bodyMedium = TextStyle(
        fontFamily = VazirmatnFontFamily,
        fontSize = 14.sp,
        lineHeight = 22.sp,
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
        fontSize = 14.sp,
        lineHeight = 20.sp,
        fontWeight = FontWeight.Medium,
        fontFeatureSettings = "tnum",
    ),
    labelMedium = TextStyle(
        fontFamily = VazirmatnFontFamily,
        fontSize = 12.sp,
        lineHeight = 17.sp,
        fontWeight = FontWeight.Medium,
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

private val TazhadShapes = Shapes(
    extraSmall = RoundedCornerShape(TazhadSpacing.badgeRadius),
    small = RoundedCornerShape(TazhadSpacing.inputRadius),
    medium = RoundedCornerShape(TazhadSpacing.cardRadius),
    large = RoundedCornerShape(TazhadSpacing.sheetRadius),
    extraLarge = RoundedCornerShape(24.dp),
)

@Composable
fun TazhadPayTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    dynamicColor: Boolean = false,
    content: @Composable () -> Unit,
) {
    val context = LocalContext.current
    val colorScheme = when {
        dynamicColor && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S -> {
            if (darkTheme) dynamicDarkColorScheme(context) else dynamicLightColorScheme(context)
        }
        darkTheme -> TazhadDarkColorScheme
        else -> TazhadLightColorScheme
    }
    val semanticColors = if (darkTheme) DarkSemanticColors else LightSemanticColors

    CompositionLocalProvider(
        LocalLayoutDirection provides LayoutDirection.Rtl,
        LocalTazhadColors provides semanticColors,
    ) {
        MaterialTheme(
            colorScheme = colorScheme,
            typography = TazhadTypography,
            shapes = TazhadShapes,
            content = content,
        )
    }
}

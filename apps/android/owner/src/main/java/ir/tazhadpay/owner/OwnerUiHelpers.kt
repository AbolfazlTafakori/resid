package ir.tazhadpay.owner

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Inbox
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import ir.tazhadpay.core.data.AppMode
import ir.tazhadpay.core.domain.LoadableState
import ir.tazhadpay.core.format.PersianFormatters
import ir.tazhadpay.core.theme.TazhadSpacing
import ir.tazhadpay.core.ui.EmptyState
import ir.tazhadpay.core.ui.ErrorState
import ir.tazhadpay.core.ui.LoadingSkeleton
import ir.tazhadpay.core.ui.TazhadOfflineBanner
import ir.tazhadpay.core.ui.TazhadPermissionDeniedState
import ir.tazhadpay.core.ui.TazhadSessionExpiredState
import ir.tazhadpay.core.ui.TazhadStaleBanner

@Composable
fun <T> OwnerLoadableContainer(
    state: LoadableState<T>,
    onRetry: () -> Unit,
    onReLogin: () -> Unit,
    modifier: Modifier = Modifier,
    skeletonCount: Int = 3,
    isPreviewEmptyOverride: Boolean = false,
    emptyTitle: String = "داده‌ای برای نمایش وجود ندارد",
    emptyDescription: String = "در حال حاضر موردی در این بخش ثبت نشده است.",
    emptyIcon: ImageVector = Icons.Rounded.Inbox,
    onResetEmptyState: (() -> Unit)? = null,
    content: @Composable (T) -> Unit,
) {
    Column(
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(TazhadSpacing.smallSectionSpacing),
    ) {
        if (isPreviewEmptyOverride) {
            EmptyState(
                title = emptyTitle,
                description = emptyDescription,
                icon = emptyIcon,
                actionLabel = onResetEmptyState?.let { "بازگشت به حالت عادی" },
                onAction = onResetEmptyState,
            )
            return
        }

        when (state) {
            is LoadableState.Loading -> LoadingSkeleton(count = skeletonCount)
            is LoadableState.Error -> {
                if (state.isSessionExpired) {
                    TazhadSessionExpiredState(onReLogin = onReLogin)
                } else if (state.isPermissionDenied) {
                    TazhadPermissionDeniedState(requiredRoleLabel = state.requiredRoleLabel ?: "عملیات مجاز")
                } else {
                    if (state.isOffline) {
                        TazhadOfflineBanner()
                    }
                    ErrorState(
                        title = "خطا در دریافت اطلاعات",
                        message = state.message,
                        onRetry = onRetry,
                    )
                }
            }
            is LoadableState.Ready -> {
                if (state.isOffline) {
                    TazhadOfflineBanner()
                }
                if (state.isStale) {
                    TazhadStaleBanner(
                        lastUpdatedText = PersianFormatters.formatRelativeFa(state.lastUpdatedIso),
                        onRefresh = onRetry,
                    )
                }
                content(state.data)
            }
        }
    }
}

fun OwnerUiState.isPreviewEmptyActive(): Boolean =
    appMode == AppMode.DESIGN_PREVIEW && previewStateOverride == PreviewStateOverride.EMPTY

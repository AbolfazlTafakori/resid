package ir.resid.app.service

private const val REPOST_WINDOW_MS = 10 * 60 * 1000L

/** Apps re-post and update a notification with a new post time, which defeats the dedupe hash. */
object NotificationRepostRule {
    fun isRepost(lastEnqueuedMs: Long?, nowMs: Long): Boolean =
        lastEnqueuedMs != null && nowMs - lastEnqueuedMs in 0 until REPOST_WINDOW_MS
}

object NotificationTextSelector {
    fun select(title: String?, bigText: String?, text: String?, messagesText: String?): String? {
        val longest = listOfNotNull(bigText, text).maxByOrNull { it.length }?.takeIf { it.isNotEmpty() }
        val content = longest ?: messagesText?.takeIf { it.isNotEmpty() } ?: return null
        return if (!title.isNullOrEmpty() && !content.contains(title)) "$title\n$content" else content
    }
}

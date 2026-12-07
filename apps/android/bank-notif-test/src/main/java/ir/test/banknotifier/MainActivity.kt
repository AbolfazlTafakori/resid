package ir.test.banknotifier

import android.app.Activity
import android.os.Bundle
import android.widget.TextView

class MainActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val label = TextView(this).apply {
            text = "Resid Test Bank Notifier Helper (ir.test.banknotifier)"
            setPadding(48, 96, 48, 48)
        }
        setContentView(label)
    }
}

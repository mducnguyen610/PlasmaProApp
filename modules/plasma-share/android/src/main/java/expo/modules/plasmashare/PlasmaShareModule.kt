package expo.modules.plasmashare

import android.content.ClipData
import android.content.Intent
import android.net.Uri
import androidx.core.content.FileProvider
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

// expo-sharing opens the share sheet inside this app's task and waits for a result. A receiver that clears the task
// (seen with ZArchiver) destroys our screen, the result never arrives, and every later share is rejected with
// "Another share request is being processed now". Here the sheet gets its own task and nothing waits.
class PlasmaShareModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PlasmaShare")

    AsyncFunction("share") { url: String, mimeType: String, title: String? ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      val file = File(requireNotNull(Uri.parse(url).path)).canonicalFile
      // Only files this app keeps for itself.
      val own = listOf(context.filesDir, context.cacheDir).map { it.canonicalFile }
      require(file.isFile && own.any { file.startsWith(it) }) { "Not a file of this app" }
      val uri = FileProvider.getUriForFile(context, context.packageName + ".SharingFileProvider", file)
      val send = Intent(Intent.ACTION_SEND).apply {
        putExtra(Intent.EXTRA_STREAM, uri)
        clipData = ClipData.newRawUri(null, uri)
        setTypeAndNormalize(mimeType)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      }
      appContext.throwingActivity.startActivity(
        Intent.createChooser(send, title).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      )
    }
  }
}

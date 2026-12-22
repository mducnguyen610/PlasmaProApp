package expo.modules.plasmabarcode

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.barcode.BarcodeScanning
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.common.InputImage
import expo.modules.camera.PictureRef
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.ByteArrayOutputStream
import java.io.File
import java.security.KeyStore
import java.util.UUID
import java.util.concurrent.TimeUnit
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.Mac
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

// Camera returns a shared bitmap, never a file in the photo gallery or cache.
class PlasmaBarcodeModule : Module() {
  private val provider = "AndroidKeyStore"
  private val encoding = Base64.NO_WRAP or Base64.URL_SAFE or Base64.NO_PADDING
  private data class Candidate(val token: String, val digest: String, val jpeg: ByteArray)
  private var pending: Candidate? = null

  @Synchronized
  private fun key(aes: Boolean, allowCreate: Boolean): SecretKey {
    val alias = if (aes) "plasma.barcode.aes.v1" else "plasma.barcode.hmac.v1"
    val store = KeyStore.getInstance(provider).apply { load(null) }
    (store.getKey(alias, null) as? SecretKey)?.let { return it }
    check(allowCreate)
    val generator = KeyGenerator.getInstance(if (aes) "AES" else "HmacSHA256", provider)
    val purposes = if (aes) KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
      else KeyProperties.PURPOSE_SIGN or KeyProperties.PURPOSE_VERIFY
    val spec = KeyGenParameterSpec.Builder(alias, purposes).setKeySize(256)
    if (aes) {
      spec.setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
    } else {
      spec.setDigests(KeyProperties.DIGEST_SHA256)
    }
    generator.init(spec.build())
    return generator.generateKey()
  }

  private fun file(id: String): File {
    require(UUID.fromString(id).toString() == id)
    val dir = File(requireNotNull(appContext.reactContext).noBackupFilesDir, "barcode-v1")
    check(dir.isDirectory || dir.mkdirs())
    return File(dir, id)
  }

  // Decode the cropped JPEG again. Reject ambiguous frames and unreadable copies.
  private fun inspect(bitmap: Bitmap, site: String, first: Boolean, expected: String? = null): Candidate? {
    val scanner = BarcodeScanning.getClient()
    try {
      fun decode(source: Bitmap): Barcode? = Tasks.await(
        scanner.process(InputImage.fromBitmap(source, 0)), 10, TimeUnit.SECONDS
      ).singleOrNull()
      val code = decode(bitmap) ?: return null
      val value = code.rawValue?.takeIf { it.isNotBlank() && it.length <= 256 && it.none(Char::isISOControl) } ?: return null
      if (!expected.isNullOrEmpty() && expected != value) return null
      val prefix = value.trimStart().lowercase()
      if (prefix.startsWith("{") || prefix.startsWith("[") || prefix.startsWith("mailto:") ||
          prefix.startsWith("begin:vcard") || prefix.startsWith("http:") || prefix.startsWith("https:") ||
          prefix.contains("://")) return null
      val rect = code.boundingBox ?: return null
      if (rect.width() < 100 || rect.height() < 32) return null
      val pad = (minOf(rect.width(), rect.height()) / 8).coerceIn(12, 64)
      rect.inset(-pad, -pad)
      if (!rect.intersect(0, 0, bitmap.width, bitmap.height)) return null
      val crop = Bitmap.createBitmap(bitmap, rect.left, rect.top, rect.width(), rect.height())
      val jpeg = ByteArrayOutputStream().use {
        check(crop.compress(Bitmap.CompressFormat.JPEG, 94, it))
        it.toByteArray()
      }
      val saved = BitmapFactory.decodeByteArray(jpeg, 0, jpeg.size) ?: return null
      val verified = decode(saved) ?: return null
      if (verified.rawValue != value || verified.format != code.format) return null
      val mac = Mac.getInstance("HmacSHA256").apply { init(key(false, first)) }
      // Keep leading zeros, case and punctuation. Scope the lookup to one hospital.
      val digest = Base64.encodeToString(mac.doFinal("v1\u0000$site\u0000$value".toByteArray()), encoding)
      return Candidate(UUID.randomUUID().toString(), digest, jpeg)
    } finally {
      scanner.close()
    }
  }

  private fun aad(id: String, patient: String, digest: String) = "v1:$id:$patient:$digest".toByteArray()

  override fun definition() = ModuleDefinition {
    Name("PlasmaBarcode")
    AsyncFunction("inspect") { picture: PictureRef, site: String, first: Boolean ->
      pending = null
      val candidate = inspect(picture.ref, site, first)
      pending = candidate
      candidate?.let { mapOf("token" to it.token, "digest" to it.digest) }
    }
    // Preview only the verified crop. Never expose the full camera bitmap.
    AsyncFunction("inspectChecked") { picture: PictureRef, site: String, first: Boolean, expected: String ->
      pending = null
      val candidate = inspect(picture.ref, site, first, expected)
      pending = candidate
      candidate?.let {
        mapOf("token" to it.token, "digest" to it.digest, "photo" to Base64.encodeToString(it.jpeg, Base64.NO_WRAP))
      }
    }
    AsyncFunction("discard") { token: String ->
      if (pending?.token == token) pending = null
    }
    AsyncFunction("save") { token: String, patient: String, digest: String, first: Boolean ->
      val item = requireNotNull(pending)
      check(token == item.token && digest == item.digest)
      pending = null
      val cipher = Cipher.getInstance("AES/GCM/NoPadding")
      cipher.init(Cipher.ENCRYPT_MODE, key(true, first))
      check(cipher.iv.size == 12)
      cipher.updateAAD(aad(token, patient, digest))
      val blob = cipher.iv + cipher.doFinal(item.jpeg)
      val target = file(token)
      check(target.createNewFile())
      try {
        target.outputStream().use { out -> out.write(blob); out.fd.sync() }
      } catch (error: Exception) {
        target.delete()
        throw error
      }
      true
    }
    AsyncFunction("read") { token: String, patient: String, digest: String ->
      val blob = file(token).readBytes()
      val cipher = Cipher.getInstance("AES/GCM/NoPadding")
      cipher.init(Cipher.DECRYPT_MODE, key(true, false), GCMParameterSpec(128, blob, 0, 12))
      cipher.updateAAD(aad(token, patient, digest))
      Base64.encodeToString(cipher.doFinal(blob, 12, blob.size - 12), Base64.NO_WRAP)
    }
    AsyncFunction("remove") { token: String -> file(token).delete() }
    OnDestroy { pending = null }
  }
}

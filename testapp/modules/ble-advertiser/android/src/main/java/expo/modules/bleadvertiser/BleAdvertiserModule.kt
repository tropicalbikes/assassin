package expo.modules.bleadvertiser

import android.bluetooth.BluetoothManager
import android.bluetooth.le.AdvertiseCallback
import android.bluetooth.le.AdvertiseData
import android.bluetooth.le.AdvertiseSettings
import android.bluetooth.le.BluetoothLeAdvertiser
import android.content.Context
import android.os.ParcelUuid
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.UUID

/**
 * Får Android-telefonen til at udsende et Bluetooth-signal (advertising),
 * så andre telefoner kan måle afstanden til den.
 *
 * Signalet indeholder service-UUID'en. Spillerens id ligger som "service data"
 * i scan-svaret, fordi der ikke er plads til begge dele i én pakke (max 31 bytes).
 */
class BleAdvertiserModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private var advertiser: BluetoothLeAdvertiser? = null
  private var callback: AdvertiseCallback? = null
  private var advertising = false

  override fun definition() = ModuleDefinition {
    Name("BleAdvertiser")

    AsyncFunction("startAdvertising") { serviceUuid: String, playerId: String, promise: Promise ->
      start(serviceUuid, playerId, promise)
    }

    AsyncFunction("stopAdvertising") { promise: Promise ->
      stop()
      promise.resolve(null)
    }

    Function("isAdvertising") {
      advertising
    }

    OnDestroy {
      stop()
    }
  }

  private fun start(serviceUuid: String, playerId: String, promise: Promise) {
    stop()
    val manager = context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
    val adapter = manager?.adapter
    if (adapter == null) {
      promise.reject("E_UNSUPPORTED", "Telefonen har ikke Bluetooth", null)
      return
    }
    if (!adapter.isEnabled) {
      promise.reject("E_POWERED_OFF", "Bluetooth er slået fra", null)
      return
    }
    val leAdvertiser = adapter.bluetoothLeAdvertiser
    if (leAdvertiser == null) {
      promise.reject("E_UNSUPPORTED", "Telefonen understøtter ikke Bluetooth-udsendelse", null)
      return
    }

    val uuid = ParcelUuid(UUID.fromString(serviceUuid))
    val settings = AdvertiseSettings.Builder()
      .setAdvertiseMode(AdvertiseSettings.ADVERTISE_MODE_LOW_LATENCY)
      .setTxPowerLevel(AdvertiseSettings.ADVERTISE_TX_POWER_HIGH)
      .setConnectable(false)
      .setTimeout(0)
      .build()
    val data = AdvertiseData.Builder()
      .setIncludeDeviceName(false)
      .setIncludeTxPowerLevel(false)
      .addServiceUuid(uuid)
      .build()
    val scanResponse = AdvertiseData.Builder()
      .setIncludeDeviceName(false)
      .setIncludeTxPowerLevel(false)
      .addServiceData(uuid, playerId.toByteArray(Charsets.UTF_8))
      .build()

    val cb = object : AdvertiseCallback() {
      override fun onStartSuccess(settingsInEffect: AdvertiseSettings?) {
        advertising = true
        promise.resolve(null)
      }

      override fun onStartFailure(errorCode: Int) {
        advertising = false
        val reason = when (errorCode) {
          ADVERTISE_FAILED_DATA_TOO_LARGE -> "data for stor"
          ADVERTISE_FAILED_TOO_MANY_ADVERTISERS -> "for mange samtidige udsendelser"
          ADVERTISE_FAILED_ALREADY_STARTED -> "allerede startet"
          ADVERTISE_FAILED_INTERNAL_ERROR -> "intern fejl"
          ADVERTISE_FAILED_FEATURE_UNSUPPORTED -> "ikke understøttet"
          else -> "fejlkode $errorCode"
        }
        promise.reject("E_ADVERTISE", "Kunne ikke starte Bluetooth-udsendelse: $reason", null)
      }
    }

    try {
      leAdvertiser.startAdvertising(settings, data, scanResponse, cb)
      advertiser = leAdvertiser
      callback = cb
    } catch (e: SecurityException) {
      promise.reject("E_UNAUTHORIZED", "Appen mangler tilladelse til Bluetooth-udsendelse", e)
    }
  }

  private fun stop() {
    val cb = callback
    val adv = advertiser
    if (cb != null && adv != null) {
      try {
        adv.stopAdvertising(cb)
      } catch (e: SecurityException) {
        // Mangler tilladelse; intet at stoppe.
      } catch (e: IllegalStateException) {
        // Bluetooth slået fra imens.
      }
    }
    callback = null
    advertiser = null
    advertising = false
  }
}

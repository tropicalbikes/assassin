import CoreBluetooth
import ExpoModulesCore

/// Får iPhonen til at udsende et Bluetooth-signal (advertising), så andre
/// telefoner kan måle afstanden til den.
///
/// På iPhone kan man kun lægge en service-UUID og et "local name" i signalet.
/// Spillerens id ligger derfor i navnet: "ASN-<id>".
/// Bemærk: iOS udsender kun navnet, mens appen er åben i forgrunden.
public class BleAdvertiserModule: Module {
  private let advertiser = Advertiser()

  public func definition() -> ModuleDefinition {
    Name("BleAdvertiser")

    AsyncFunction("startAdvertising") { (serviceUuid: String, playerId: String, promise: Promise) in
      self.advertiser.start(serviceUuid: serviceUuid, playerId: playerId, promise: promise)
    }

    AsyncFunction("stopAdvertising") { (promise: Promise) in
      self.advertiser.stop()
      promise.resolve()
    }

    Function("isAdvertising") { () -> Bool in
      return self.advertiser.isAdvertising
    }
  }
}

private final class Advertiser: NSObject, CBPeripheralManagerDelegate {
  private var manager: CBPeripheralManager?
  private var pending: (data: [String: Any], promise: Promise)?
  private(set) var isAdvertising = false

  func start(serviceUuid: String, playerId: String, promise: Promise) {
    DispatchQueue.main.async {
      let data: [String: Any] = [
        CBAdvertisementDataServiceUUIDsKey: [CBUUID(string: serviceUuid)],
        CBAdvertisementDataLocalNameKey: "ASN-\(playerId)",
      ]
      if let old = self.pending {
        old.promise.reject("E_REPLACED", "Erstattet af et nyt kald")
      }
      self.pending = (data, promise)
      if self.manager == nil {
        // Delegaten kaldes på hovedtråden. Når Bluetooth er klar, startes udsendelsen.
        self.manager = CBPeripheralManager(delegate: self, queue: DispatchQueue.main)
      } else {
        self.startIfReady()
      }
    }
  }

  func stop() {
    DispatchQueue.main.async {
      self.manager?.stopAdvertising()
      self.isAdvertising = false
      if let p = self.pending {
        p.promise.reject("E_STOPPED", "Stoppet")
        self.pending = nil
      }
    }
  }

  private func startIfReady() {
    guard let manager = manager, let p = pending else { return }
    switch manager.state {
    case .poweredOn:
      if manager.isAdvertising {
        manager.stopAdvertising()
      }
      manager.startAdvertising(p.data)
    // Svaret kommer i peripheralManagerDidStartAdvertising.
    case .unknown, .resetting:
      // Venter på peripheralManagerDidUpdateState.
      break
    case .poweredOff:
      fail("E_POWERED_OFF", "Bluetooth er slået fra")
    case .unauthorized:
      fail("E_UNAUTHORIZED", "Appen har ikke tilladelse til Bluetooth")
    case .unsupported:
      fail("E_UNSUPPORTED", "Telefonen understøtter ikke Bluetooth-udsendelse")
    @unknown default:
      fail("E_UNKNOWN", "Ukendt Bluetooth-tilstand")
    }
  }

  private func fail(_ code: String, _ message: String) {
    isAdvertising = false
    pending?.promise.reject(code, message)
    pending = nil
  }

  func peripheralManagerDidUpdateState(_ peripheral: CBPeripheralManager) {
    if peripheral.state != .poweredOn {
      isAdvertising = false
    }
    startIfReady()
  }

  func peripheralManagerDidStartAdvertising(_ peripheral: CBPeripheralManager, error: Error?) {
    if let error = error {
      fail("E_ADVERTISE", error.localizedDescription)
      return
    }
    isAdvertising = true
    pending?.promise.resolve()
    pending = nil
  }
}

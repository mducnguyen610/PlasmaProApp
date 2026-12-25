import ExpoModulesCore

public final class PlasmaSegModule: Module {
  private let engine = V5Engine()

  public func definition() -> ModuleDefinition {
    Name("PlasmaSeg")

    AsyncFunction("segment") { (uri: String) -> String in
      try self.engine.segment(uri)
    }

    OnDestroy { self.engine.close() }
  }
}

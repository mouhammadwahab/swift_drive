import '../config/runtime_config.dart';
import 'api_client.dart';
import 'sp_vehicle_client.dart';

/// Points [ApiClient] and [SpVehicleClient] at the same base URL as
/// [RuntimeConfig] (compile-time default or persisted override).
///
/// Call after [RuntimeConfig.load] on startup and whenever the user saves a
/// new API endpoint.
void rebaseAllClients([String? baseUrl]) {
  final url = baseUrl ?? RuntimeConfig.instance.apiBaseUrl;
  ApiClient.instance.rebaseUrl(url);
  SpVehicleClient.instance.rebaseUrl(url);
}

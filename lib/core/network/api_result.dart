/// Helpers for the standard backend response shape:
///
///   { "success": true, "data": { ... } }
///
/// where `data` is sometimes a Map (single resource), sometimes a List, and
/// sometimes a Map containing the actual list/object under a named key
/// (e.g. `data.conversations`).
class ApiResult {
  ApiResult._();

  /// Returns `body['data']` as a `Map<String, dynamic>?` regardless of
  /// whether the backend wraps it in `{ data: { ... } }` or returns the
  /// payload at the top level.
  static Map<String, dynamic>? data(dynamic body) {
    if (body is Map) {
      final inner = body['data'];
      if (inner is Map) return inner.cast<String, dynamic>();
      // Some endpoints already return the payload at the top level.
      return body.cast<String, dynamic>();
    }
    return null;
  }

  /// Returns the list at `body.data.<key>` (or `body.<key>`, or
  /// `body.data` if it's already a List). Always returns a non-null List
  /// (possibly empty) so callers don't need null-checks.
  static List<dynamic> list(dynamic body, String key) {
    if (body is Map) {
      final inner = body['data'];
      if (inner is List) return inner;
      if (inner is Map) {
        final v = inner[key];
        if (v is List) return v;
      }
      final v = body[key];
      if (v is List) return v;
    }
    if (body is List) return body;
    return const <dynamic>[];
  }

  /// Returns the map at `body.data.<key>` (or `body.<key>`).
  static Map<String, dynamic>? mapAt(dynamic body, String key) {
    if (body is Map) {
      final inner = body['data'];
      if (inner is Map) {
        final v = inner[key];
        if (v is Map) return v.cast<String, dynamic>();
      }
      final v = body[key];
      if (v is Map) return v.cast<String, dynamic>();
    }
    return null;
  }
}

/// Mongo / JSON often sends numbers as strings; avoid `as num` casts that throw.
int parseIntLoose(dynamic v, [int fallback = 0]) {
  if (v == null) return fallback;
  if (v is int) return v;
  if (v is num) return v.toInt();
  if (v is String) {
    final t = v.trim();
    if (t.isEmpty) return fallback;
    final i = int.tryParse(t);
    if (i != null) return i;
    final d = double.tryParse(t);
    if (d != null) return d.toInt();
  }
  return fallback;
}

num? parseNumLoose(dynamic v) {
  if (v == null) return null;
  if (v is num) return v;
  if (v is String) {
    final t = v.trim();
    if (t.isEmpty) return null;
    return num.tryParse(t);
  }
  return null;
}

double parseDoubleLoose(dynamic v, [double fallback = 0]) {
  final n = parseNumLoose(v);
  return n?.toDouble() ?? fallback;
}

/// ObjectId from REST may be a String or `{ "$oid": "..." }`.
String? parseIdLoose(dynamic v) {
  if (v == null) return null;
  if (v is String) return v;
  if (v is Map) {
    final oid = v[r'$oid'] ?? v['oid'];
    if (oid != null) return oid.toString();
  }
  return v.toString();
}

import 'package:intl/intl.dart';

class AppFormat {
  AppFormat._();

  /// Pakistani Rupees — primary display currency for the app.
  static final _money = NumberFormat.currency(
    locale: 'en_PK',
    symbol: 'Rs. ',
    decimalDigits: 0,
  );
  static final _moneyCompact = NumberFormat.currency(
    locale: 'en_PK',
    symbol: 'Rs. ',
    decimalDigits: 0,
  );
  static final _date = DateFormat('MMM d, yyyy');
  static final _dateShort = DateFormat('MMM d');
  static final _time = DateFormat('h:mm a');
  static final _dateTime = DateFormat('MMM d, h:mm a');

  static String money(num value) => _money.format(value);
  static String moneyCompact(num value) => _moneyCompact.format(value);
  static String date(DateTime d) => _date.format(d);
  static String dateShort(DateTime d) => _dateShort.format(d);
  static String time(DateTime d) => _time.format(d);
  static String dateTime(DateTime d) => _dateTime.format(d);

  static String dateRange(DateTime a, DateTime b) {
    if (a.year == b.year && a.month == b.month) {
      return '${DateFormat('MMM d').format(a)} - ${DateFormat('d, yyyy').format(b)}';
    }
    return '${_dateShort.format(a)} - ${_date.format(b)}';
  }

  static String relativeTime(DateTime time) {
    final now = DateTime.now();
    final diff = now.difference(time);
    if (diff.inSeconds < 60) return 'Just now';
    if (diff.inMinutes < 60) return '${diff.inMinutes}m ago';
    if (diff.inHours < 24) return '${diff.inHours}h ago';
    if (diff.inDays < 7) return '${diff.inDays}d ago';
    return _date.format(time);
  }
}

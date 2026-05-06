import 'package:get/get.dart';

/// Lets child screens (e.g. [HomeScreen]) switch the main bottom-nav tab without
/// pushing a new route. [AppShell] listens and animates its [PageView].
class ShellNavController extends GetxController {
  static ShellNavController get to => Get.find();

  final RxInt currentTab = 0.obs;

  void goToTab(int index) {
    if (index >= 0 && index <= 3) currentTab.value = index;
  }
}

String initialsFromDisplayName(String name) {
  final parts = name
      .trim()
      .split(RegExp(r'\s+'))
      .where((s) => s.isNotEmpty)
      .toList();
  if (parts.isEmpty) return 'U';
  if (parts.length == 1) return parts.first.substring(0, 1).toUpperCase();
  return (parts.first.substring(0, 1) + parts.last.substring(0, 1))
      .toUpperCase();
}

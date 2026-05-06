import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../../controllers/home_controller.dart';
import '../../../controllers/shell_nav_controller.dart';
import '../../widgets/banners/offline_banner.dart';
import '../../widgets/nav/swift_bottom_nav.dart';
import '../bookings/my_bookings_screen.dart';
import '../chat/chats_screen.dart';
import '../home/home_screen.dart';
import '../profile/profile_screen.dart';

class AppShell extends StatefulWidget {
  final int initialIndex;
  const AppShell({super.key, this.initialIndex = 0});

  @override
  State<AppShell> createState() => _AppShellState();
}

class _KeepAliveTab extends StatefulWidget {
  final Widget child;
  const _KeepAliveTab({required this.child});

  @override
  State<_KeepAliveTab> createState() => _KeepAliveTabState();
}

class _KeepAliveTabState extends State<_KeepAliveTab>
    with AutomaticKeepAliveClientMixin {
  @override
  bool get wantKeepAlive => true;

  @override
  Widget build(BuildContext context) {
    super.build(context);
    return widget.child;
  }
}

class _AppShellState extends State<AppShell> {
  late int _index;
  late PageController _pageController;
  Worker? _tabWorker;

  static const List<Widget> _pages = [
    _KeepAliveTab(child: HomeScreen()),
    _KeepAliveTab(child: MyBookingsScreen()),
    _KeepAliveTab(child: ChatsScreen()),
    _KeepAliveTab(child: ProfileScreen()),
  ];

  static const List<SwiftNavItem> _items = [
    SwiftNavItem(icon: Icons.home_rounded, label: 'Home'),
    SwiftNavItem(icon: Icons.event_note_outlined, label: 'Bookings'),
    SwiftNavItem(icon: Icons.chat_bubble_outline, label: 'Chat'),
    SwiftNavItem(icon: Icons.person_outline, label: 'Profile'),
  ];

  @override
  void initState() {
    super.initState();
    if (!Get.isRegistered<HomeController>()) {
      Get.put(HomeController(), permanent: true);
    }
    final shellNav = Get.put(ShellNavController(), permanent: true);
    _index = widget.initialIndex;
    _pageController = PageController(initialPage: widget.initialIndex);
    shellNav.currentTab.value = widget.initialIndex;
    _tabWorker = ever(shellNav.currentTab, (int i) {
      if (!mounted) return;
      // Defer setState / PageView sync so we never run during a parent build
      // (GetX may notify listeners synchronously when the tab value changes).
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!mounted) return;
        if (_index != i) setState(() => _index = i);
        if (!_pageController.hasClients) return;
        final cur =
            _pageController.page?.round() ?? _pageController.initialPage;
        if (cur != i) {
          _pageController.animateToPage(
            i,
            duration: const Duration(milliseconds: 280),
            curve: Curves.easeOutCubic,
          );
        }
      });
    });
  }

  @override
  void dispose() {
    _tabWorker?.dispose();
    _pageController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      extendBody: true,
      body: Stack(
        children: [
          PageView(
            controller: _pageController,
            onPageChanged: (i) {
              if (!mounted) return;
              if (_index != i) setState(() => _index = i);
              final nav = Get.find<ShellNavController>();
              if (nav.currentTab.value != i) nav.currentTab.value = i;
            },
            children: _pages,
          ),
          const Align(
            alignment: Alignment.topCenter,
            child: OfflineBanner(),
          ),
        ],
      ),
      bottomNavigationBar: SwiftBottomNav(
        currentIndex: _index,
        onTap: (i) => Get.find<ShellNavController>().currentTab.value = i,
        items: _items,
      ),
    );
  }
}

import 'dart:async';

import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../../config/routes/app_routes.dart';
import '../../../config/theme/app_colors.dart';
import '../../../core/constants/app_sizes.dart';
import '../../../core/widgets/app_snackbar.dart';
import '../../../controllers/auth_controller.dart';
import '../../../controllers/booking_controller.dart';
import '../../widgets/headers/blue_header.dart';

class ProfileScreen extends StatelessWidget {
  const ProfileScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final auth = Get.find<AuthController>();
    return Scaffold(
      backgroundColor: AppColors.scaffoldBg,
      body: Obx(() {
        final online = auth.isBackendOnline.value;

        // Prefer Firebase for email/photo so the card matches the signed-in
        // account; backend augments name when the user has edited their profile.
        final displayName = auth.displayFullName;
        final email = auth.displayEmail;
        final photoUrl = auth.displayPhotoUrl;
        final initials = auth.displayInitials;

        return RefreshIndicator(
          color: AppColors.primary,
          onRefresh: () async {
            if (online) {
              await auth.refreshProfile();
            } else {
              await auth.retryBackend();
            }
          },
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: EdgeInsets.zero,
            children: [
              Stack(
                clipBehavior: Clip.none,
                children: [
                  const BlueHeader(
                    title: 'Profile',
                    showBack: false,
                    height: 132,
                  ),
                  Positioned(
                    left: AppSizes.pagePadding,
                    right: AppSizes.pagePadding,
                    bottom: -54,
                    child: _IdentityCard(
                      name: displayName,
                      email: email,
                      photoUrl: photoUrl,
                      initials: initials,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 70),
              Padding(
                padding: const EdgeInsets.symmetric(
                    horizontal: AppSizes.pagePadding),
                child: _StatusChip(
                  online: online,
                  hasBackendSession: auth.hasBackendSession.value,
                  onRetry: () => auth.retryBackend(),
                ),
              ),
              const SizedBox(height: 14),
              Padding(
                padding: const EdgeInsets.symmetric(
                    horizontal: AppSizes.pagePadding),
                child: _BookingStatsStrip(showWhenEmpty: online),
              ),
              const SizedBox(height: 8),
              Padding(
                padding: const EdgeInsets.symmetric(
                    horizontal: AppSizes.pagePadding),
                child: _MenuGroup(
                  title: 'Activity',
                  entries: [
                    _MenuEntry(
                      icon: Icons.event_note_outlined,
                      label: 'My bookings',
                      onTap: () => Get.toNamed(AppRoutes.myBookings),
                    ),
                    _MenuEntry(
                      icon: Icons.favorite_outline,
                      label: 'Saved cars',
                      onTap: () => Get.toNamed(AppRoutes.favorites),
                    ),
                    _MenuEntry(
                      icon: Icons.notifications_none_rounded,
                      label: 'Notifications',
                      onTap: () => Get.toNamed(AppRoutes.notifications),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 14),
              Padding(
                padding: const EdgeInsets.symmetric(
                    horizontal: AppSizes.pagePadding),
                child: _MenuGroup(
                  title: 'Account',
                  entries: [
                    _MenuEntry(
                      icon: Icons.badge_outlined,
                      label: 'CNIC & driving licence',
                      onTap: () => Get.toNamed(AppRoutes.editProfile),
                    ),
                    _MenuEntry(
                      icon: Icons.settings_outlined,
                      label: 'Settings',
                      onTap: () => Get.toNamed(AppRoutes.settings),
                    ),
                    _MenuEntry(
                      icon: Icons.help_outline,
                      label: 'Help & support',
                      onTap: () => Get.toNamed(AppRoutes.helpSupport),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 14),
              Padding(
                padding: const EdgeInsets.symmetric(
                    horizontal: AppSizes.pagePadding),
                child: _MenuGroup(
                  title: 'Legal',
                  entries: [
                    _MenuEntry(
                      icon: Icons.privacy_tip_outlined,
                      label: 'Privacy policy',
                      onTap: () => Get.toNamed(AppRoutes.privacyPolicy),
                    ),
                    _MenuEntry(
                      icon: Icons.description_outlined,
                      label: 'Terms of service',
                      onTap: () => Get.toNamed(AppRoutes.termsOfService),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 18),
              Padding(
                padding: const EdgeInsets.symmetric(
                    horizontal: AppSizes.pagePadding),
                child: _LogoutCard(
                  onTap: () => _confirmLogout(auth),
                ),
              ),
              const SizedBox(height: 18),
              const Center(child: _VersionFooter()),
              const SizedBox(height: 100),
            ],
          ),
        );
      }),
    );
  }

  Future<void> _confirmLogout(AuthController auth) async {
    final ok = await Get.defaultDialog<bool>(
      title: 'Log out?',
      middleText: 'You\'ll need to sign in again to use the app.',
      textCancel: 'Stay',
      textConfirm: 'Log out',
      confirmTextColor: Colors.white,
      onConfirm: () => Get.back(result: true),
      onCancel: () {},
    );
    if (ok == true) {
      await auth.logout();
      AppSnackBar.success(
        'You\'ve been signed out.',
        duration: AppSnackBar.briefSuccess,
      );
      Get.offAllNamed(AppRoutes.authWrapper);
    }
  }
}

// ---------------------------------------------------------------------------
// Identity card (floats over the BlueHeader curve).
// ---------------------------------------------------------------------------

class _IdentityCard extends StatelessWidget {
  final String name;
  final String email;
  final String? photoUrl;
  final String initials;

  const _IdentityCard({
    required this.name,
    required this.email,
    required this.initials,
    this.photoUrl,
  });

  @override
  Widget build(BuildContext context) {
    final hasPhoto = photoUrl != null &&
        (photoUrl!.startsWith('http://') ||
            photoUrl!.startsWith('https://'));
    return Material(
      color: Colors.white,
      borderRadius: BorderRadius.circular(20),
      elevation: 8,
      shadowColor: Colors.black.withValues(alpha: 0.12),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.center,
          children: [
            CircleAvatar(
              radius: 32,
              backgroundColor: AppColors.primaryTint,
              backgroundImage:
                  hasPhoto ? CachedNetworkImageProvider(photoUrl!) : null,
              child: hasPhoto
                  ? null
                  : Text(
                      initials,
                      style: const TextStyle(
                        color: AppColors.primary,
                        fontWeight: FontWeight.w700,
                        fontSize: 22,
                      ),
                    ),
            ),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    name,
                    style: const TextStyle(
                      fontSize: 17,
                      fontWeight: FontWeight.w700,
                      color: AppColors.textPrimary,
                      height: 1.15,
                    ),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                  if (email.isNotEmpty) ...[
                    const SizedBox(height: 4),
                    Text(
                      email,
                      style: const TextStyle(
                        fontSize: 12.5,
                        color: AppColors.textMuted,
                      ),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

// ---------------------------------------------------------------------------
// Status chip - replaces the misleading "Sign in to sync" pill with an
// honest signal about backend reachability.
// ---------------------------------------------------------------------------

class _StatusChip extends StatelessWidget {
  final bool online;
  final bool hasBackendSession;
  final VoidCallback onRetry;

  const _StatusChip({
    required this.online,
    required this.hasBackendSession,
    required this.onRetry,
  });

  @override
  Widget build(BuildContext context) {
    final synced = online && hasBackendSession;
    final color = synced ? AppColors.success : AppColors.warning;
    final bg = color.withValues(alpha: 0.12);
    final label = synced
        ? 'Account synced with Swift Drive'
        : (online
            ? 'Signing in...'
            : 'Working offline');
    final icon = synced
        ? Icons.verified_rounded
        : (online ? Icons.sync : Icons.cloud_off_rounded);
    return Container(
      padding: const EdgeInsets.fromLTRB(12, 10, 8, 10),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: color.withValues(alpha: 0.25)),
      ),
      child: Row(
        children: [
          Icon(icon, size: 16, color: color),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              label,
              style: TextStyle(
                fontSize: 12.5,
                fontWeight: FontWeight.w600,
                color: color,
              ),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
            ),
          ),
          if (!synced)
            Material(
              color: Colors.transparent,
              child: InkWell(
                borderRadius: BorderRadius.circular(8),
                onTap: onRetry,
                child: Padding(
                  padding: const EdgeInsets.symmetric(
                      horizontal: 8, vertical: 4),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(Icons.refresh, size: 14, color: color),
                      const SizedBox(width: 4),
                      Text(
                        'Retry',
                        style: TextStyle(
                          color: color,
                          fontSize: 12,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

// ---------------------------------------------------------------------------
// Booking stats strip - hidden when offline + no bookings cached.
// ---------------------------------------------------------------------------

class _BookingStatsStrip extends StatelessWidget {
  /// When false (offline) we hide the strip entirely if there are no cached
  /// bookings, instead of showing three "0" tiles which feel broken.
  final bool showWhenEmpty;
  const _BookingStatsStrip({required this.showWhenEmpty});

  @override
  Widget build(BuildContext context) {
    if (!Get.isRegistered<BookingController>()) {
      return const SizedBox.shrink();
    }
    final bc = Get.find<BookingController>();
    return Obx(() {
      final list = bc.bookings;
      if (list.isEmpty && !showWhenEmpty) {
        return const SizedBox.shrink();
      }
      final upcoming = list.where((b) => b.isUpcoming).length;
      final active = list.where((b) => b.isActive).length;
      final completed = list.where((b) => b.isCompleted).length;
      return Row(
        children: [
          Expanded(
            child: _StatTile(
              label: 'Upcoming',
              value: '$upcoming',
              icon: Icons.schedule_outlined,
            ),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: _StatTile(
              label: 'Active',
              value: '$active',
              icon: Icons.directions_car_outlined,
            ),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: _StatTile(
              label: 'Done',
              value: '$completed',
              icon: Icons.check_circle_outline,
            ),
          ),
        ],
      );
    });
  }
}

class _StatTile extends StatelessWidget {
  final String label;
  final String value;
  final IconData icon;
  const _StatTile({
    required this.label,
    required this.value,
    required this.icon,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 8),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.outline),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.04),
            blurRadius: 8,
            offset: const Offset(0, 2),
          ),
        ],
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, color: AppColors.primary, size: 22),
          const SizedBox(height: 6),
          Text(
            value,
            style: const TextStyle(
              fontSize: 18,
              fontWeight: FontWeight.w800,
              color: AppColors.textPrimary,
            ),
          ),
          Text(
            label,
            style: const TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w500,
              color: AppColors.textMuted,
            ),
            textAlign: TextAlign.center,
          ),
        ],
      ),
    );
  }
}

// ---------------------------------------------------------------------------
// Grouped menu cards (replaces individual MenuLinkTiles).
// ---------------------------------------------------------------------------

class _MenuGroup extends StatelessWidget {
  final String title;
  final List<_MenuEntry> entries;

  const _MenuGroup({required this.title, required this.entries});

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: const EdgeInsets.only(left: 4, bottom: 8),
          child: Text(
            title,
            style: const TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w700,
              color: AppColors.textMuted,
              letterSpacing: 0.4,
            ),
          ),
        ),
        Material(
          color: Colors.white,
          borderRadius: BorderRadius.circular(16),
          elevation: 0,
          child: Container(
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: AppColors.outline),
            ),
            child: Column(
              children: [
                for (int i = 0; i < entries.length; i++) ...[
                  if (i > 0)
                    const Padding(
                      padding: EdgeInsets.symmetric(horizontal: 16),
                      child: Divider(
                        height: 1,
                        thickness: 1,
                        color: AppColors.outline,
                      ),
                    ),
                  entries[i],
                ],
              ],
            ),
          ),
        ),
      ],
    );
  }
}

class _MenuEntry extends StatelessWidget {
  final IconData icon;
  final String label;
  final VoidCallback onTap;
  const _MenuEntry({
    required this.icon,
    required this.label,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.transparent,
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
          child: Row(
            children: [
              Container(
                width: 36,
                height: 36,
                decoration: BoxDecoration(
                  color: AppColors.primaryTint,
                  borderRadius: BorderRadius.circular(10),
                ),
                alignment: Alignment.center,
                child: Icon(icon, color: AppColors.primary, size: 19),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Text(
                  label,
                  style: const TextStyle(
                    fontSize: 14.5,
                    fontWeight: FontWeight.w600,
                    color: AppColors.textPrimary,
                  ),
                ),
              ),
              const Icon(
                Icons.chevron_right_rounded,
                color: AppColors.textMuted,
                size: 22,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

// ---------------------------------------------------------------------------
// Hidden developer-mode gesture: long-press the version footer 7 times to
// reveal the API endpoint screen. The counter resets after 3 seconds of
// inactivity so casual taps don't accidentally trigger it.
// ---------------------------------------------------------------------------

class _VersionFooter extends StatefulWidget {
  const _VersionFooter();

  @override
  State<_VersionFooter> createState() => _VersionFooterState();
}

class _VersionFooterState extends State<_VersionFooter> {
  static const int _unlockThreshold = 7;
  static const Duration _resetWindow = Duration(seconds: 3);

  int _count = 0;
  Timer? _resetTimer;

  void _handleLongPress() {
    _resetTimer?.cancel();
    final next = _count + 1;
    if (next >= _unlockThreshold) {
      _count = 0;
      AppSnackBar.success('Developer mode unlocked');
      Get.toNamed(AppRoutes.apiEndpoint);
      return;
    }
    _count = next;
    final remaining = _unlockThreshold - next;
    if (next >= 3) {
      AppSnackBar.info('$remaining more to unlock developer mode');
    }
    _resetTimer = Timer(_resetWindow, () => _count = 0);
  }

  @override
  void dispose() {
    _resetTimer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onLongPress: _handleLongPress,
      child: const Padding(
        padding: EdgeInsets.symmetric(horizontal: 24, vertical: 6),
        child: Text(
          'Swift Drive v1.0.0',
          style: TextStyle(
            fontSize: 11,
            color: AppColors.textMuted,
          ),
        ),
      ),
    );
  }
}

class _LogoutCard extends StatelessWidget {
  final VoidCallback onTap;
  const _LogoutCard({required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Material(
      color: AppColors.danger.withValues(alpha: 0.08),
      borderRadius: BorderRadius.circular(16),
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
          child: Row(
            children: [
              Container(
                width: 36,
                height: 36,
                decoration: BoxDecoration(
                  color: AppColors.danger.withValues(alpha: 0.16),
                  borderRadius: BorderRadius.circular(10),
                ),
                alignment: Alignment.center,
                child: const Icon(
                  Icons.logout_rounded,
                  color: AppColors.danger,
                  size: 19,
                ),
              ),
              const SizedBox(width: 12),
              const Expanded(
                child: Text(
                  'Log out',
                  style: TextStyle(
                    fontSize: 14.5,
                    fontWeight: FontWeight.w700,
                    color: AppColors.danger,
                  ),
                ),
              ),
              const Icon(
                Icons.chevron_right_rounded,
                color: AppColors.danger,
                size: 22,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

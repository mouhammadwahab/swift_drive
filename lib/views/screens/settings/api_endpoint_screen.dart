import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:get/get.dart';

import '../../../config/theme/app_colors.dart';
import '../../../controllers/auth_controller.dart';
import '../../../core/config/runtime_config.dart';
import '../../../core/constants/app_sizes.dart';
import '../../../core/network/network_rebase.dart';
import '../../../core/network/reachability_probe.dart';
import '../../../core/network/socket_client.dart';
import '../../../core/widgets/app_snackbar.dart';
import '../../widgets/headers/blue_header.dart';

/// Developer-only screen that lets the user inspect / override the API base
/// URL at runtime (useful when the compile-time default `10.0.2.2:6000`
/// won't resolve from a real device).
class ApiEndpointScreen extends StatefulWidget {
  const ApiEndpointScreen({super.key});

  @override
  State<ApiEndpointScreen> createState() => _ApiEndpointScreenState();
}

class _ApiEndpointScreenState extends State<ApiEndpointScreen> {
  late final TextEditingController _controller;
  bool _testing = false;
  bool _saving = false;
  bool _detectingIp = false;
  String? _lastTestMessage;
  bool? _lastTestOk;

  @override
  void initState() {
    super.initState();
    _controller = TextEditingController(
      text: RuntimeConfig.instance.apiBaseUrl,
    );
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  Future<void> _test() async {
    if (_testing) return;
    FocusScope.of(context).unfocus();
    setState(() {
      _testing = true;
      _lastTestMessage = null;
      _lastTestOk = null;
    });
    final candidate = _controller.text.trim();
    if (candidate.isEmpty) {
      setState(() {
        _testing = false;
        _lastTestOk = false;
        _lastTestMessage = 'Please enter a URL first.';
      });
      return;
    }
    final previous = RuntimeConfig.instance.apiBaseUrl;
    // Temporarily flip the override so [ReachabilityProbe] hits the candidate
    // URL, then restore it. We don't persist until the user hits Save.
    await RuntimeConfig.instance.setApiBaseUrl(candidate);
    ReachabilityProbe.invalidateCooldown();
    final ok = await ReachabilityProbe.probe(force: true);
    await RuntimeConfig.instance.setApiBaseUrl(previous);
    if (!mounted) return;
    setState(() {
      _testing = false;
      _lastTestOk = ok;
      _lastTestMessage = ok
          ? 'Reachable - /health responded.'
          : (RuntimeConfig.instance.lastReachabilityError.value ??
              'Could not reach the server.');
    });
  }

  Future<void> _save() async {
    if (_saving) return;
    FocusScope.of(context).unfocus();
    setState(() => _saving = true);
    final url = _controller.text.trim();
    await RuntimeConfig.instance.setApiBaseUrl(url);
    final effective = RuntimeConfig.instance.apiBaseUrl;
    rebaseAllClients(effective);
    SocketClient.instance.disconnect();
    ReachabilityProbe.invalidateCooldown();
    await Get.find<AuthController>().retryBackend();
    if (!mounted) return;
    setState(() => _saving = false);
    final ok = RuntimeConfig.instance.backendReachable.value;
    if (ok) {
      AppSnackBar.success('Connected. Loading your data...');
      Get.back();
    } else {
      AppSnackBar.error(
        RuntimeConfig.instance.lastReachabilityError.value ??
            'Saved, but still cannot reach the backend.',
      );
    }
  }

  Future<void> _reset() async {
    setState(() => _saving = true);
    await RuntimeConfig.instance.clearOverride();
    final effective = RuntimeConfig.instance.apiBaseUrl;
    rebaseAllClients(effective);
    SocketClient.instance.disconnect();
    if (!mounted) return;
    setState(() {
      _saving = false;
      _controller.text = effective;
      _lastTestMessage = null;
      _lastTestOk = null;
    });
    AppSnackBar.success('Reverted to compile default.');
  }

  void _applyPreset(String url) {
    _controller.text = url;
    setState(() {
      _lastTestMessage = null;
      _lastTestOk = null;
    });
  }

  /// Best-effort scan of the device's IPv4 interfaces to suggest a likely
  /// LAN address pattern. We can't see the laptop's IP from inside the app
  /// (different machine), but we can see the **device's** address — the
  /// first three octets of which are a strong hint for what the host's
  /// LAN IP looks like.
  Future<void> _autoDetectHostIp() async {
    if (_detectingIp) return;
    setState(() => _detectingIp = true);
    String? deviceLanIp;
    try {
      final interfaces = await NetworkInterface.list(
        type: InternetAddressType.IPv4,
        includeLoopback: false,
        includeLinkLocal: false,
      );
      for (final iface in interfaces) {
        for (final addr in iface.addresses) {
          if (addr.address.startsWith('10.') ||
              addr.address.startsWith('192.168.') ||
              _isCarrierGradeOr172Private(addr.address)) {
            deviceLanIp = addr.address;
            break;
          }
        }
        if (deviceLanIp != null) break;
      }
    } catch (_) {/* ignore */}
    if (!mounted) return;
    setState(() => _detectingIp = false);
    if (deviceLanIp == null) {
      AppSnackBar.info(
        'No LAN IPv4 found on this device. Connect to the same Wi-Fi as your '
        'computer or use ADB Reverse.',
      );
      return;
    }
    final parts = deviceLanIp.split('.');
    if (parts.length != 4) return;
    final subnet = '${parts[0]}.${parts[1]}.${parts[2]}';
    final candidate = 'http://$subnet.1:6000';
    _controller.text = candidate;
    setState(() {
      _lastTestMessage =
          'Suggested $candidate (your device is on $deviceLanIp). '
          'Edit the last octet to match your computer\'s IP.';
      _lastTestOk = null;
    });
  }

  bool _isCarrierGradeOr172Private(String addr) {
    if (!addr.startsWith('172.')) return false;
    final octet2 = int.tryParse(addr.split('.').elementAt(1)) ?? 0;
    return octet2 >= 16 && octet2 <= 31;
  }

  @override
  Widget build(BuildContext context) {
    final compileDefault = RuntimeConfig.instance.compileDefault;
    return Scaffold(
      backgroundColor: AppColors.scaffoldBg,
      body: Column(
        children: [
          const BlueHeader(title: 'API endpoint'),
          Expanded(
            child: ListView(
              padding: const EdgeInsets.all(AppSizes.pagePadding),
              children: [
                _HelpCard(
                  isPhysicalDevice: !_isEmulator(),
                ),
                const SizedBox(height: AppSizes.lg),
                const _Label('Base URL'),
                TextField(
                  controller: _controller,
                  autocorrect: false,
                  enableSuggestions: false,
                  keyboardType: TextInputType.url,
                  textInputAction: TextInputAction.done,
                  onSubmitted: (_) => _test(),
                  decoration: InputDecoration(
                    hintText: 'http://192.168.x.x:6000',
                    filled: true,
                    fillColor: Colors.white,
                    suffixIcon: IconButton(
                      tooltip: 'Paste',
                      icon: const Icon(Icons.content_paste, size: 18),
                      onPressed: () async {
                        final data =
                            await Clipboard.getData(Clipboard.kTextPlain);
                        final text = data?.text?.trim();
                        if (text != null && text.isNotEmpty) {
                          _controller.text = text;
                        }
                      },
                    ),
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(12),
                      borderSide:
                          const BorderSide(color: AppColors.outline),
                    ),
                    enabledBorder: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(12),
                      borderSide:
                          const BorderSide(color: AppColors.outline),
                    ),
                  ),
                ),
                const SizedBox(height: 14),
                const _Label('Quick presets'),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    _PresetChip(
                      icon: Icons.usb_rounded,
                      label: 'ADB tunnel (recommended)',
                      // 127.0.0.1 avoids "Failed host lookup: localhost" on some Android devices.
                      url: 'http://127.0.0.1:6000',
                      onTap: _applyPreset,
                      featured: true,
                    ),
                    _PresetChip(
                      icon: Icons.android,
                      label: 'Android emulator',
                      url: 'http://10.0.2.2:6000',
                      onTap: _applyPreset,
                    ),
                    _PresetChip(
                      icon: Icons.phone_iphone,
                      label: 'iOS simulator',
                      url: 'http://localhost:6000',
                      onTap: _applyPreset,
                    ),
                    _PresetChip(
                      icon: Icons.restore,
                      label: 'Compile default',
                      url: compileDefault,
                      onTap: _applyPreset,
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                TextButton.icon(
                  onPressed: _detectingIp ? null : _autoDetectHostIp,
                  icon: _detectingIp
                      ? const SizedBox(
                          width: 14,
                          height: 14,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Icon(Icons.troubleshoot, size: 18),
                  label: const Text('Suggest a host IP from my network'),
                ),
                const SizedBox(height: AppSizes.lg),
                Row(
                  children: [
                    Expanded(
                      child: OutlinedButton.icon(
                        onPressed: _testing ? null : _test,
                        icon: _testing
                            ? const SizedBox(
                                width: 16,
                                height: 16,
                                child: CircularProgressIndicator(
                                    strokeWidth: 2),
                              )
                            : const Icon(Icons.network_check, size: 18),
                        label: Text(_testing ? 'Testing...' : 'Test'),
                        style: OutlinedButton.styleFrom(
                          minimumSize: const Size.fromHeight(48),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(12),
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      flex: 2,
                      child: FilledButton(
                        onPressed: _saving ? null : _save,
                        style: FilledButton.styleFrom(
                          minimumSize: const Size.fromHeight(48),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(12),
                          ),
                        ),
                        child: _saving
                            ? const SizedBox(
                                width: 16,
                                height: 16,
                                child: CircularProgressIndicator(
                                  color: Colors.white,
                                  strokeWidth: 2,
                                ),
                              )
                            : const Text('Save & reconnect'),
                      ),
                    ),
                  ],
                ),
                if (_lastTestMessage != null) ...[
                  const SizedBox(height: 14),
                  _ResultBanner(
                    ok: _lastTestOk == true,
                    message: _lastTestMessage!,
                  ),
                ],
                const SizedBox(height: 18),
                const _AdbInstructions(),
                const SizedBox(height: 8),
                Center(
                  child: TextButton.icon(
                    onPressed: _saving ? null : _reset,
                    icon: const Icon(Icons.restore, size: 18),
                    label: const Text('Reset to compile default'),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  // We can't reliably detect emulator vs real device without a platform
  // channel, but we can infer it: the emulator default 10.0.2.2 obviously
  // works on the emulator. On a real device the user almost certainly has
  // an override or the URL points at a LAN IP. Returning false here biases
  // the help text towards real-device wording.
  bool _isEmulator() => false;
}

// ---------------------------------------------------------------------------

class _HelpCard extends StatelessWidget {
  final bool isPhysicalDevice;
  const _HelpCard({required this.isPhysicalDevice});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.fromLTRB(14, 12, 14, 14),
      decoration: BoxDecoration(
        color: AppColors.primaryTint,
        borderRadius: BorderRadius.circular(14),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Row(
            children: [
              Icon(Icons.lightbulb_outline,
                  size: 18, color: AppColors.primary),
              SizedBox(width: 8),
              Text(
                'Connect to your backend',
                style: TextStyle(
                  fontSize: 13.5,
                  fontWeight: FontWeight.w700,
                  color: AppColors.primary,
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          const Text(
            "On a real device the emulator default 10.0.2.2 won't resolve. "
            'Pick one of the options below:',
            style: TextStyle(
              fontSize: 12.5,
              color: AppColors.textPrimary,
              height: 1.45,
            ),
          ),
          const SizedBox(height: 10),
          _HelpBullet(
            num: '1',
            title: 'ADB tunnel (easiest, USB only)',
            body:
                'In a terminal on your computer run:\n  adb reverse tcp:6000 tcp:6000\nThen pick the "ADB tunnel" preset (uses 127.0.0.1 so Android can resolve the host).',
          ),
          const SizedBox(height: 8),
          _HelpBullet(
            num: '2',
            title: 'LAN IP (Wi-Fi)',
            body:
                'Make sure the phone and computer share the same Wi-Fi. '
                'Find your computer\'s IP (Windows: ipconfig, macOS/Linux: '
                'ifconfig) and use http://<that-ip>:6000.',
          ),
        ],
      ),
    );
  }
}

class _HelpBullet extends StatelessWidget {
  final String num;
  final String title;
  final String body;
  const _HelpBullet({
    required this.num,
    required this.title,
    required this.body,
  });

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Container(
          width: 22,
          height: 22,
          decoration: const BoxDecoration(
            color: AppColors.primary,
            shape: BoxShape.circle,
          ),
          alignment: Alignment.center,
          child: Text(
            num,
            style: const TextStyle(
              color: Colors.white,
              fontSize: 11,
              fontWeight: FontWeight.w700,
            ),
          ),
        ),
        const SizedBox(width: 10),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                title,
                style: const TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w700,
                  color: AppColors.textPrimary,
                ),
              ),
              const SizedBox(height: 2),
              Text(
                body,
                style: const TextStyle(
                  fontSize: 12,
                  color: AppColors.textSecondary,
                  height: 1.4,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _AdbInstructions extends StatelessWidget {
  const _AdbInstructions();

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.surfaceVariant,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Row(
            children: [
              Icon(Icons.terminal_rounded,
                  size: 16, color: AppColors.textSecondary),
              SizedBox(width: 6),
              Text(
                'ADB Reverse cheat sheet',
                style: TextStyle(
                  fontSize: 12.5,
                  fontWeight: FontWeight.w700,
                  color: AppColors.textPrimary,
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          _CodeBlock(
            text:
                'adb reverse tcp:6000 tcp:6000\nadb reverse --list',
          ),
          const SizedBox(height: 8),
          const Text(
            'After running the command above on your computer, the device '
            'can reach your backend at http://127.0.0.1:6000 over the USB '
            'cable - no Wi-Fi needed. Re-run after every reboot or '
            'unplug-replug.',
            style: TextStyle(
              fontSize: 11.5,
              color: AppColors.textSecondary,
              height: 1.4,
            ),
          ),
        ],
      ),
    );
  }
}

class _CodeBlock extends StatelessWidget {
  final String text;
  const _CodeBlock({required this.text});

  @override
  Widget build(BuildContext context) {
    return Stack(
      children: [
        Container(
          width: double.infinity,
          padding: const EdgeInsets.fromLTRB(12, 10, 36, 10),
          decoration: BoxDecoration(
            color: AppColors.surfaceDark,
            borderRadius: BorderRadius.circular(10),
          ),
          child: SelectableText(
            text,
            style: const TextStyle(
              fontSize: 12,
              fontFamily: 'monospace',
              color: AppColors.textPrimaryDark,
              height: 1.6,
            ),
          ),
        ),
        Positioned(
          top: 4,
          right: 4,
          child: IconButton(
            padding: EdgeInsets.zero,
            constraints: const BoxConstraints.tightFor(width: 28, height: 28),
            tooltip: 'Copy',
            icon: const Icon(Icons.copy, size: 14, color: Colors.white70),
            onPressed: () {
              Clipboard.setData(ClipboardData(text: text));
              AppSnackBar.success('Copied');
            },
          ),
        ),
      ],
    );
  }
}

class _Label extends StatelessWidget {
  final String text;
  const _Label(this.text);

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 6, left: 2),
      child: Text(
        text,
        style: const TextStyle(
          fontSize: 12.5,
          fontWeight: FontWeight.w600,
          color: AppColors.textMuted,
        ),
      ),
    );
  }
}

class _PresetChip extends StatelessWidget {
  final IconData icon;
  final String label;
  final String url;
  final bool featured;
  final ValueChanged<String> onTap;

  const _PresetChip({
    required this.icon,
    required this.label,
    required this.url,
    required this.onTap,
    this.featured = false,
  });

  @override
  Widget build(BuildContext context) {
    final fg = featured ? Colors.white : AppColors.primary;
    final bg = featured ? AppColors.primary : Colors.white;
    return Material(
      color: bg,
      borderRadius: BorderRadius.circular(20),
      child: InkWell(
        borderRadius: BorderRadius.circular(20),
        onTap: () => onTap(url),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(20),
            border: Border.all(
              color: featured
                  ? AppColors.primary
                  : AppColors.outline,
            ),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(icon, size: 14, color: fg),
              const SizedBox(width: 6),
              Text(
                label,
                style: TextStyle(
                  color: fg,
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ResultBanner extends StatelessWidget {
  final bool ok;
  final String message;

  const _ResultBanner({required this.ok, required this.message});

  @override
  Widget build(BuildContext context) {
    final color = ok ? AppColors.success : AppColors.error;
    final bg = ok
        ? AppColors.success.withValues(alpha: 0.1)
        : AppColors.error.withValues(alpha: 0.1);
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: color.withValues(alpha: 0.3)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(ok ? Icons.check_circle : Icons.error_outline,
              color: color, size: 18),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              message,
              style: TextStyle(
                fontSize: 12.5,
                color: color,
                fontWeight: FontWeight.w500,
                height: 1.45,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

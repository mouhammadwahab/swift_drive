import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../config/theme/app_colors.dart';
import 'app_snackbar.dart';

/// Bottom sheet: show number, copy, and dial via [tel:].
Future<void> showContactPhoneSheet(
  BuildContext context, {
  required String contactName,
  required String? rawPhone,
}) async {
  final phone = rawPhone?.trim();
  if (phone == null || phone.isEmpty) {
    AppSnackBar.warning('No phone number on file for this contact.');
    return;
  }

  await showModalBottomSheet<void>(
    context: context,
    showDragHandle: true,
    builder: (ctx) => SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              contactName,
              style: const TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.w700,
                color: AppColors.textPrimary,
              ),
            ),
            const SizedBox(height: 4),
            SelectableText(
              phone,
              style: const TextStyle(
                fontSize: 15,
                color: AppColors.textMuted,
              ),
            ),
            const SizedBox(height: 20),
            FilledButton.icon(
              onPressed: () async {
                await Clipboard.setData(ClipboardData(text: phone));
                if (ctx.mounted) Navigator.pop(ctx);
                AppSnackBar.success('Phone number copied.', duration: AppSnackBar.briefSuccess);
              },
              icon: const Icon(Icons.copy),
              label: const Text('Copy number'),
            ),
            const SizedBox(height: 12),
            OutlinedButton.icon(
              onPressed: () async {
                final dial = phone.replaceAll(RegExp(r'[\s\-]'), '');
                final uri = Uri(scheme: 'tel', path: dial);
                if (await canLaunchUrl(uri)) {
                  await launchUrl(uri, mode: LaunchMode.externalApplication);
                  if (ctx.mounted) Navigator.pop(ctx);
                } else {
                  AppSnackBar.error('Could not start a phone call.');
                }
              },
              icon: const Icon(Icons.call_outlined),
              label: const Text('Call'),
            ),
          ],
        ),
      ),
    ),
  );
}

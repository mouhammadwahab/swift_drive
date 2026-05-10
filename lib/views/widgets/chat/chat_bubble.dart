import 'package:flutter/material.dart';

import '../../../config/theme/app_colors.dart';
import '../../../core/utils/formatters.dart';

class ChatBubble extends StatelessWidget {
  final String text;
  final DateTime timestamp;
  final bool fromMe;

  const ChatBubble({
    super.key,
    required this.text,
    required this.timestamp,
    required this.fromMe,
  });

  @override
  Widget build(BuildContext context) {
    final align = fromMe ? CrossAxisAlignment.end : CrossAxisAlignment.start;
    final bg = fromMe ? AppColors.primary : AppColors.surfaceVariant;
    final fg = fromMe ? Colors.white : AppColors.textPrimary;
    final radius = fromMe
        ? const BorderRadius.only(
            topLeft: Radius.circular(18),
            topRight: Radius.circular(18),
            bottomLeft: Radius.circular(18),
            bottomRight: Radius.circular(4),
          )
        : const BorderRadius.only(
            topLeft: Radius.circular(18),
            topRight: Radius.circular(18),
            bottomLeft: Radius.circular(4),
            bottomRight: Radius.circular(18),
          );
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Column(
        crossAxisAlignment: align,
        children: [
          ConstrainedBox(
            constraints: BoxConstraints(
              maxWidth: MediaQuery.of(context).size.width * 0.72,
            ),
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
              decoration: BoxDecoration(color: bg, borderRadius: radius),
              child: Text(
                text,
                style: TextStyle(color: fg, fontSize: 14, height: 1.35),
              ),
            ),
          ),
          const SizedBox(height: 4),
          Text(
            AppFormat.time(timestamp),
            style: const TextStyle(fontSize: 10, color: AppColors.textMuted),
          ),
        ],
      ),
    );
  }
}

class ChatImageBubble extends StatelessWidget {
  final String imageUrl;
  final DateTime timestamp;
  final bool fromMe;
  const ChatImageBubble({
    super.key,
    required this.imageUrl,
    required this.timestamp,
    required this.fromMe,
  });

  @override
  Widget build(BuildContext context) {
    final align = fromMe ? CrossAxisAlignment.end : CrossAxisAlignment.start;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Column(
        crossAxisAlignment: align,
        children: [
          Container(
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: AppColors.primary, width: 2),
            ),
            padding: const EdgeInsets.all(2),
            child: ClipRRect(
              borderRadius: BorderRadius.circular(14),
              child: SizedBox(
                width: 200,
                height: 130,
                child: imageUrl.startsWith('http')
                    ? Image.network(imageUrl, fit: BoxFit.cover)
                    : Image.asset(
                        imageUrl,
                        fit: BoxFit.cover,
                        errorBuilder: (_, __, ___) => Container(
                          color: AppColors.surfaceVariant,
                          alignment: Alignment.center,
                          child: const Icon(Icons.image, color: AppColors.primary),
                        ),
                      ),
              ),
            ),
          ),
          const SizedBox(height: 4),
          Text(
            AppFormat.time(timestamp),
            style: const TextStyle(fontSize: 10, color: AppColors.textMuted),
          ),
        ],
      ),
    );
  }
}

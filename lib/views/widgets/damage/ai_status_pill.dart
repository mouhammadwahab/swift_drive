import 'package:flutter/material.dart';

import '../../../config/theme/app_colors.dart';

/// "AI is checking your car for damages" pill with a small bot icon on a
/// white circular badge. Used at the top of the inspection camera UI.
class AiStatusPill extends StatelessWidget {
  final String message;
  final IconData icon;

  const AiStatusPill({
    super.key,
    this.message = 'AI is checking your car for damages',
    this.icon = Icons.smart_toy_outlined,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.fromLTRB(6, 6, 16, 6),
      decoration: BoxDecoration(
        color: AppColors.primary,
        borderRadius: BorderRadius.circular(40),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 32,
            height: 32,
            decoration: const BoxDecoration(
              color: Colors.white,
              shape: BoxShape.circle,
            ),
            alignment: Alignment.center,
            child: Icon(icon, color: AppColors.primary, size: 18),
          ),
          const SizedBox(width: 10),
          Flexible(
            child: Text(
              message,
              style: const TextStyle(
                color: Colors.white,
                fontSize: 13,
                fontWeight: FontWeight.w500,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

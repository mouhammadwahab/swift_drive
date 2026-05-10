import 'package:flutter/material.dart';

import '../../config/theme/app_colors.dart';
import '../../models/driver_model.dart';

/// Driver block for booking detail flows (receipt, confirmation, checkout).
class BookingDriverSummary extends StatelessWidget {
  final DriverModel driver;
  final bool dense;

  const BookingDriverSummary({
    super.key,
    required this.driver,
    this.dense = false,
  });

  @override
  Widget build(BuildContext context) {
    final avatarSize = dense ? 44.0 : 52.0;
    return Container(
      padding: EdgeInsets.all(dense ? 10 : 12),
      decoration: BoxDecoration(
        color: AppColors.surfaceVariant,
        borderRadius: BorderRadius.circular(dense ? 12 : 14),
        border: Border.all(color: AppColors.outline),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(12),
            child: Container(
              width: avatarSize,
              height: avatarSize,
              color: AppColors.primaryTint,
              alignment: Alignment.center,
              child: driver.photoUrl != null && driver.photoUrl!.isNotEmpty
                  ? Image.network(
                      driver.photoUrl!,
                      width: avatarSize,
                      height: avatarSize,
                      fit: BoxFit.cover,
                      errorBuilder: (_, __, ___) =>
                          const Icon(Icons.person, color: AppColors.primary),
                    )
                  : const Icon(Icons.person, color: AppColors.primary),
            ),
          ),
          SizedBox(width: dense ? 10 : 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  driver.displayName,
                  style: TextStyle(
                    fontSize: dense ? 13 : 14,
                    fontWeight: FontWeight.w700,
                    color: AppColors.textPrimary,
                  ),
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                ),
                if (driver.phone.isNotEmpty) ...[
                  const SizedBox(height: 4),
                  Row(
                    children: [
                      Icon(
                        Icons.phone_outlined,
                        size: dense ? 13 : 14,
                        color: AppColors.textMuted,
                      ),
                      const SizedBox(width: 4),
                      Expanded(
                        child: Text(
                          driver.phone,
                          style: TextStyle(
                            fontSize: dense ? 11 : 12,
                            color: AppColors.textPrimary,
                            fontWeight: FontWeight.w500,
                          ),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                    ],
                  ),
                ],
                if (driver.ratingCount > 0) ...[
                  const SizedBox(height: 4),
                  Row(
                    children: [
                      Icon(
                        Icons.star_rounded,
                        size: dense ? 14 : 15,
                        color: AppColors.star,
                      ),
                      const SizedBox(width: 2),
                      Text(
                        '${driver.ratingAverage.toStringAsFixed(1)} (${driver.ratingCount} ${driver.ratingCount == 1 ? 'review' : 'reviews'})',
                        style: TextStyle(
                          fontSize: dense ? 11 : 12,
                          color: AppColors.textMuted,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ],
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

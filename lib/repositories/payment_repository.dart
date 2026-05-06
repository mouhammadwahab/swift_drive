/// Payload from `POST /api/payments/:paymentId/create-intent`.
class PaymentIntentPayload {
  final String clientSecret;
  final String publishableKey;
  final String? paymentIntentId;

  const PaymentIntentPayload({
    required this.clientSecret,
    required this.publishableKey,
    this.paymentIntentId,
  });
}

abstract class PaymentRepository {
  Future<PaymentIntentPayload> createIntent(String paymentId);

  /// Call when Payment Sheet completes so the server marks the payment paid
  /// (webhooks may be unavailable in local/dev).
  Future<void> syncIntentAfterSuccessfulSheet(String paymentId);
}

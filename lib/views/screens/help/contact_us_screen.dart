import 'package:flutter/material.dart';

import '../../../config/theme/app_colors.dart';
import '../../../core/constants/app_sizes.dart';
import '../../../core/utils/validators.dart';
import '../../../core/widgets/app_snackbar.dart';
import '../../widgets/headers/blue_header.dart';
import '../../widgets/inputs/figma_text_field.dart';

class ContactUsScreen extends StatefulWidget {
  const ContactUsScreen({super.key});

  @override
  State<ContactUsScreen> createState() => _ContactUsScreenState();
}

class _ContactUsScreenState extends State<ContactUsScreen> {
  final _formKey = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _subject = TextEditingController();
  final _message = TextEditingController();
  bool _submitting = false;

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    _subject.dispose();
    _message.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() => _submitting = true);
    await Future.delayed(const Duration(milliseconds: 700));
    setState(() => _submitting = false);
    AppSnackBar.success("Thanks! We'll get back to you shortly.");
    _name.clear();
    _email.clear();
    _subject.clear();
    _message.clear();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.scaffoldBg,
      body: Column(
        children: [
          const BlueHeader(title: 'Contact Us'),
          Expanded(
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(AppSizes.pagePadding),
              child: Form(
                key: _formKey,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    FigmaTextField(
                      controller: _name,
                      label: 'Your name',
                      prefixIcon: Icons.person_outline,
                      validator: (v) => Validators.required(v, field: 'Name'),
                    ),
                    const SizedBox(height: AppSizes.md),
                    FigmaTextField(
                      controller: _email,
                      label: 'Email',
                      prefixIcon: Icons.email_outlined,
                      keyboardType: TextInputType.emailAddress,
                      validator: Validators.email,
                    ),
                    const SizedBox(height: AppSizes.md),
                    FigmaTextField(
                      controller: _subject,
                      label: 'Subject',
                      prefixIcon: Icons.subject,
                      validator: (v) =>
                          Validators.required(v, field: 'Subject'),
                    ),
                    const SizedBox(height: AppSizes.md),
                    FigmaTextField(
                      controller: _message,
                      label: 'Message',
                      prefixIcon: Icons.message_outlined,
                      maxLines: 5,
                      validator: (v) =>
                          Validators.required(v, field: 'Message'),
                    ),
                    const SizedBox(height: AppSizes.xl),
                    FilledButton.icon(
                      onPressed: _submitting ? null : _submit,
                      style: FilledButton.styleFrom(
                        minimumSize: const Size.fromHeight(54),
                      ),
                      icon: _submitting
                          ? const SizedBox(
                              width: 18,
                              height: 18,
                              child: CircularProgressIndicator(
                                strokeWidth: 2.4,
                                color: Colors.white,
                              ),
                            )
                          : const Icon(Icons.send),
                      label: Text(
                        _submitting ? 'Sending…' : 'Send message',
                        style: const TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w600,
                        ),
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

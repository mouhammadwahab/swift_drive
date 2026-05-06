'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Navbar } from '@/components/Navbar';
import {
  IoHelpCircleOutline,
  IoCheckmarkCircle,
  IoMailOutline,
  IoCallOutline,
  IoMapOutline,
  IoChevronDownOutline,
  IoSearchOutline,
} from 'react-icons/io5';

const faqCategories = [
  {
    name: 'Getting Started',
    items: [
      {
        q: 'How do I create an account?',
        a: 'Click on "Sign Up" on the login page, fill in your details, and follow the instructions. You\'ll receive a confirmation email to complete the registration.',
      },
      {
        q: 'How do I reset my password?',
        a: 'On the login page, click "Forgot Password" and enter your email. Follow the link in the email you receive to reset your password.',
      },
      {
        q: 'What information do I need to book a vehicle?',
        a: 'You\'ll need a valid driver\'s license, proof of insurance, and a valid payment method. Some vehicle categories may have additional requirements.',
      },
    ],
  },
  {
    name: 'Bookings',
    items: [
      {
        q: 'How do I make a booking?',
        a: 'Navigate to the vehicles page, select a vehicle, choose your rental dates and location, and complete the booking process with payment.',
      },
      {
        q: 'Can I modify my booking?',
        a: 'Yes, you can modify your booking up to 24 hours before the pickup date. Click on the booking in your dashboard and select "Edit Booking".',
      },
      {
        q: 'What is the cancellation policy?',
        a: 'Cancellations made more than 7 days before pickup receive a full refund. Cancellations within 7 days may incur fees depending on the vehicle and booking terms.',
      },
      {
        q: 'Can I extend my rental period?',
        a: 'Yes, you can extend your rental if the vehicle is available. Visit your dashboard, select the active booking, and click "Extend Rental".',
      },
    ],
  },
  {
    name: 'Inspections',
    items: [
      {
        q: 'Why do I need to submit inspections?',
        a: 'Inspections document the vehicle condition before and after rental, protecting both you and the rental company from disputes about vehicle damage.',
      },
      {
        q: 'What should I check during pre-rental inspection?',
        a: 'Check exterior paint, tires, windows, lights, interior condition, mileage, and fuel level. Take photos of any existing damage.',
      },
      {
        q: 'How do I submit inspection photos?',
        a: 'On the booking details page, scroll to the inspection section, click "Add Photos", upload your images, and submit the inspection form.',
      },
      {
        q: 'Can the system detect damage automatically?',
        a: 'Yes, our AI-powered system analyzes inspection photos to detect and report potential damage automatically.',
      },
    ],
  },
  {
    name: 'Payments',
    items: [
      {
        q: 'What payment methods do you accept?',
        a: 'We accept credit cards, debit cards, and digital wallets. All payments are processed securely using industry-standard encryption.',
      },
      {
        q: 'Is there a deposit required?',
        a: 'Yes, a security deposit is required at booking. The amount depends on the vehicle type and rental period. It\'s fully refunded if no damage occurs.',
      },
      {
        q: 'Will I receive an invoice?',
        a: 'Yes, you\'ll receive a detailed invoice after completing your rental. It\'s available in your dashboard and sent to your email.',
      },
    ],
  },
  {
    name: 'Support',
    items: [
      {
        q: 'What should I do if I have an accident?',
        a: 'Contact our support team immediately. Don\'t move the vehicle unless it\'s unsafe. Take photos and collect contact information from other parties involved.',
      },
      {
        q: 'How do I report a vehicle issue?',
        a: 'Use the "Report Issue" button in your booking details or contact our support team directly via phone or email.',
      },
      {
        q: 'How can I contact customer support?',
        a: 'You can reach us via email, phone, or live chat. Contact details are available at the bottom of this page.',
      },
    ],
  },
];

export default function HelpPage() {
  const router = useRouter();
  const [expandedItems, setExpandedItems] = useState({});
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(null);

  const toggleItem = (id) => {
    setExpandedItems((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const filteredCategories = selectedCategory
    ? faqCategories.filter((cat) => cat.name === selectedCategory)
    : faqCategories;

  const searchFilteredItems = filteredCategories.map((category) => ({
    ...category,
    items: category.items.filter(
      (item) =>
        item.q.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.a.toLowerCase().includes(searchQuery.toLowerCase())
    ),
  })).filter((cat) => cat.items.length > 0);

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {/* Header */}
        <div className="text-center mb-12">
          <div className="flex justify-center mb-4">
            <IoHelpCircleOutline className="w-16 h-16 text-blue-600" />
          </div>
          <h1 className="text-4xl font-bold text-gray-900 mb-3">Help & Support</h1>
          <p className="text-xl text-gray-600">
            Find answers to common questions and get support
          </p>
        </div>

        {/* Search Bar */}
        <div className="mb-8">
          <div className="relative">
            <IoSearchOutline className="absolute left-4 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              placeholder="Search for help..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-12 pr-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>
        </div>

        {/* Category Filters */}
        <div className="flex flex-wrap gap-2 mb-8">
          <button
            onClick={() => setSelectedCategory(null)}
            className={`px-4 py-2 rounded-full font-medium transition ${
              selectedCategory === null
                ? 'bg-blue-600 text-white'
                : 'bg-white text-gray-700 border border-gray-300 hover:border-gray-400'
            }`}
          >
            All Categories
          </button>
          {faqCategories.map((cat) => (
            <button
              key={cat.name}
              onClick={() => setSelectedCategory(cat.name)}
              className={`px-4 py-2 rounded-full font-medium transition ${
                selectedCategory === cat.name
                  ? 'bg-blue-600 text-white'
                  : 'bg-white text-gray-700 border border-gray-300 hover:border-gray-400'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {/* FAQ Items */}
        <div className="space-y-6 mb-12">
          {searchFilteredItems.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-gray-500 text-lg">No results found for "{searchQuery}"</p>
            </div>
          ) : (
            searchFilteredItems.map((category) => (
              <div key={category.name}>
                <h2 className="text-2xl font-bold text-gray-900 mb-4">{category.name}</h2>
                <div className="space-y-3">
                  {category.items.map((item, idx) => {
                    const itemId = `${category.name}-${idx}`;
                    const isExpanded = expandedItems[itemId];

                    return (
                      <button
                        key={itemId}
                        onClick={() => toggleItem(itemId)}
                        className="w-full text-left bg-white border border-gray-300 rounded-lg hover:border-gray-400 transition"
                      >
                        <div className="p-4 flex items-start gap-3">
                          <IoCheckmarkCircle className="w-6 h-6 text-green-600 flex-shrink-0 mt-0.5" />
                          <div className="flex-1">
                            <p className="font-semibold text-gray-900 mb-1">{item.q}</p>
                            {isExpanded && (
                              <p className="text-gray-600 mt-2">{item.a}</p>
                            )}
                          </div>
                          <IoChevronDownOutline
                            className={`w-5 h-5 text-gray-400 flex-shrink-0 transition ${
                              isExpanded ? 'transform rotate-180' : ''
                            }`}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Contact Support */}
        <div className="bg-blue-50 border-2 border-blue-200 rounded-lg p-8 mb-8">
          <h2 className="text-2xl font-bold text-gray-900 mb-6">Didn't find what you need?</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                icon: IoMailOutline,
                title: 'Email Us',
                value: 'support@swiftdrive.com',
                description: 'Send us an email and we\'ll respond within 24 hours',
              },
              {
                icon: IoCallOutline,
                title: 'Call Us',
                value: '+1 (555) 123-4567',
                description: 'Available 24/7 for urgent assistance',
              },
              {
                icon: IoMapOutline,
                title: 'Visit Us',
                value: 'SwiftDrive HQ',
                description: 'Visit our office for in-person support',
              },
            ].map((contact, idx) => {
              const Icon = contact.icon;
              return (
                <div key={idx} className="bg-white p-6 rounded-lg text-center">
                  <Icon className="w-12 h-12 text-blue-600 mx-auto mb-3" />
                  <h3 className="font-semibold text-gray-900 mb-1">{contact.title}</h3>
                  <p className="text-blue-600 font-medium mb-2">{contact.value}</p>
                  <p className="text-sm text-gray-600">{contact.description}</p>
                </div>
              );
            })}
          </div>
        </div>

        {/* CTA Button */}
        <div className="text-center">
          <button
            onClick={() => router.push('/dashboard')}
            className="inline-flex items-center gap-2 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium transition"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    </div>
  );
}

# 🚗 Postman Testing Guide - Add Vehicle

## Quick Start (3 Steps)

### Step 1: Login as Service Provider
1. Open folder **"02 - Service Provider Auth"**
2. Run **"Login"** request
3. Token will auto-save to `{{token}}` variable ✅

### Step 2: Choose Your Method
- **Option A:** With Images (form-data) - Recommended for realistic testing
- **Option B:** JSON Only (no images) - Faster for quick testing

### Step 3: Send Request
Click **Send** and check response!

---

## Option A: Add Vehicle WITH Images (Recommended)

### 1. Select the Request
- Folder: **"03 - Vehicle Management"**
- Request: **"Add Vehicle (with Images)"**

### 2. The Body is Already Set Up!
The request is in **form-data** mode with all fields pre-filled:

#### Basic Info (already filled)
- `make` = Toyota
- `model` = Camry
- `year` = 2023
- `category` = sedan
- `color` = Silver
- `registrationNumber` = ABC-1234
- `vinNumber` = 1HGBH41JXMN109186

#### Specifications (already filled)
- `specifications[transmission]` = automatic
- `specifications[fuelType]` = petrol
- `specifications[seatingCapacity]` = 5
- `specifications[mileage]` = 15
- `specifications[engineCapacity]` = 2.5L
- `specifications[horsepower]` = 203
- `specifications[doors]` = 4

#### Features (already filled)
- `features[]` = ac
- `features[]` = gps
- `features[]` = bluetooth
- `features[]` = usb

#### Pricing (already filled)
- `pricing[perDay]` = 50
- `pricing[perWeek]` = 300
- `pricing[perMonth]` = 1000
- `pricing[currency]` = USD
- `pricing[securityDeposit]` = 500

#### Location (already filled)
- `location[address]` = 123 Main St
- `location[city]` = New York
- `location[state]` = NY
- `location[country]` = USA
- `location[zipCode]` = 10001

#### Condition (already filled)
- `condition[overall]` = excellent
- `condition[currentMileage]` = 15000

#### Insurance (already filled)
- `insurance[provider]` = State Farm
- `insurance[policyNumber]` = POL123456
- `insurance[expiryDate]` = 2026-12-31

### 3. ADD YOUR IMAGES (Important!)

Scroll down in the form-data body to find the **`images`** fields:

![Postman Images Field](https://i.imgur.com/example.png)

**Two `images` fields are already there:**
1. First `images` field - Type: **File**
2. Second `images` field - Type: **File**

**To add images:**
1. Click on the first `images` field
2. On the right side, click **"Select Files"**
3. Choose an image from your computer (car photo)
4. Repeat for the second `images` field
5. **Add more images** (optional):
   - Click **"Bulk Edit"** at top-right
   - Add more lines like: `images:file`
   - Or click the **"+"** button to duplicate the row

**Supported formats:**
- JPEG, JPG, PNG, GIF, WebP
- Max 5MB per image
- Up to 10 images total

### 4. Click Send!

**Expected Response:**
```json
{
  "success": true,
  "message": "Vehicle added successfully. Pending admin approval.",
  "data": {
    "vehicle": {
      "_id": "675a1234567890abcdef1234",
      "make": "Toyota",
      "model": "Camry",
      "registrationNumber": "ABC-1234",
      "images": [
        {
          "url": "https://res.cloudinary.com/...car-front.jpg",
          "isPrimary": true,
          "uploadedAt": "2024-12-12T10:30:00.000Z",
          "_id": "675a..."
        },
        {
          "url": "https://res.cloudinary.com/...car-side.jpg",
          "isPrimary": false,
          "uploadedAt": "2024-12-12T10:30:01.000Z",
          "_id": "675a..."
        }
      ],
      "approvalStatus": "pending",
      "owner": "675a...",
      "availability": {
        "status": "available"
      }
    },
    "imagesUploaded": 2
  }
}
```

---

## Option B: Add Vehicle JSON Only (No Images)

### 1. Select the Request
- Folder: **"03 - Vehicle Management"**
- Request: **"Add Vehicle (JSON Only)"**

### 2. The Body is Ready to Use!
The request is in **raw JSON** mode. Just click **Send**!

**Pre-filled JSON Body:**
```json
{
  "make": "Honda",
  "model": "Accord",
  "year": 2024,
  "category": "sedan",
  "color": "Black",
  "registrationNumber": "XYZ-5678",
  "vinNumber": "2HGBH41JXMN109187",
  "specifications": {
    "transmission": "automatic",
    "fuelType": "petrol",
    "seatingCapacity": 5,
    "mileage": 16,
    "engineCapacity": "2.0L",
    "horsepower": 192,
    "doors": 4
  },
  "features": ["ac", "gps", "bluetooth", "usb"],
  "pricing": {
    "perDay": 45,
    "perWeek": 280,
    "perMonth": 950,
    "currency": "USD",
    "securityDeposit": 450
  },
  "location": {
    "address": "456 Oak Ave",
    "city": "Los Angeles",
    "state": "CA",
    "country": "USA",
    "zipCode": "90001"
  },
  "condition": {
    "overall": "excellent",
    "currentMileage": 12000
  },
  "insurance": {
    "provider": "Geico",
    "policyNumber": "POL789012",
    "expiryDate": "2026-11-30"
  }
}
```

### 3. Customize (Optional)
You can modify any values directly in the JSON editor.

### 4. Click Send!

**Expected Response:**
```json
{
  "success": true,
  "message": "Vehicle added successfully. Pending admin approval.",
  "data": {
    "vehicle": {
      "_id": "675a1234567890abcdef5678",
      "make": "Honda",
      "model": "Accord",
      "registrationNumber": "XYZ-5678",
      "images": [],
      "approvalStatus": "pending",
      ...
    },
    "imagesUploaded": 0
  }
}
```

**Note:** Images array is empty. You can add images later using the **"Add Vehicle Images"** endpoint.

---

## 📝 Field Requirements

### Required Fields (MUST include)
- ✅ `make` - Vehicle manufacturer (e.g., Toyota, Honda)
- ✅ `model` - Vehicle model (e.g., Camry, Accord)
- ✅ `year` - Manufacturing year (1900-2026)
- ✅ `category` - One of: sedan, suv, hatchback, luxury, sports, van, truck, electric
- ✅ `color` - Vehicle color
- ✅ `registrationNumber` - **MUST BE UNIQUE** (e.g., ABC-1234)
- ✅ `specifications.transmission` - automatic or manual
- ✅ `specifications.fuelType` - petrol, diesel, electric, or hybrid
- ✅ `specifications.seatingCapacity` - Number (2-15)
- ✅ `specifications.mileage` - Km per liter
- ✅ `pricing.perDay` - Daily rental rate
- ✅ `pricing.securityDeposit` - Security deposit amount
- ✅ `location.address` - Full address
- ✅ `location.city` - City name
- ✅ `location.country` - Country name
- ✅ `condition.currentMileage` - Current odometer reading
- ✅ `insurance.expiryDate` - Format: YYYY-MM-DD

### Optional Fields
- `vinNumber` - Vehicle Identification Number (unique if provided)
- `specifications.engineCapacity` - e.g., "2.5L"
- `specifications.horsepower` - Number
- `specifications.doors` - Number (2-5)
- `features[]` - Array of features
- `pricing.perWeek` - Weekly rate
- `pricing.perMonth` - Monthly rate
- `pricing.currency` - Default: USD
- `location.state` - State/Province
- `location.zipCode` - Postal code
- `condition.overall` - excellent, good, or fair
- `insurance.provider` - Insurance company name
- `insurance.policyNumber` - Policy ID

---

## 🎯 Testing Workflow

### Complete Flow:
1. **Login** → Run "Service Provider Login" request
2. **Add Vehicle** → Run "Add Vehicle (with Images)" or "Add Vehicle (JSON Only)"
3. **Check Response** → Verify `vehicleId` is auto-saved
4. **View Vehicle** → Run "Get Vehicle by ID" request
5. **Verify Images** → Copy image URLs from response and open in browser

---

## ⚙️ Environment Variables

Make sure these are set in your collection variables:

| Variable | Description | Auto-Set? |
|----------|-------------|-----------|
| `{{baseUrl}}` | http://localhost:6000 | Manual |
| `{{token}}` | Service Provider JWT token | ✅ Auto (after login) |
| `{{vehicleId}}` | Created vehicle ID | ✅ Auto (after add vehicle) |
| `{{providerId}}` | Service Provider ID | ✅ Auto (after login) |

To check variables:
1. Click **"Variables"** tab in collection
2. Verify `Current Value` column

---

## 🐛 Common Issues & Solutions

### Issue 1: "Authentication required"
**Solution:** 
- Make sure you ran the **Login** request first
- Check if `{{token}}` variable is set
- Token expires after 30 days - login again if needed

### Issue 2: "Registration number already exists"
**Solution:**
- Change the `registrationNumber` to something unique
- Format: ABC-1234, XYZ-9999, etc.
- Each vehicle must have unique registration

### Issue 3: "Validation error"
**Solution:**
- Check required fields are filled
- Verify `year` is between 1900-2026
- Check `category` is one of: sedan, suv, hatchback, luxury, sports, van, truck, electric
- Ensure `insurance.expiryDate` is in YYYY-MM-DD format

### Issue 4: Image upload failing
**Solution:**
- Check file size is under 5MB
- Verify file format: JPEG, JPG, PNG, GIF, or WebP
- Make sure Cloudinary credentials are set in `.env`
- Try uploading fewer images

### Issue 5: "File too large"
**Solution:**
- Compress images before upload
- Use image compression tools online
- Each image must be under 5MB

---

## 💡 Pro Tips

1. **Test without images first** - Use JSON Only method to verify basic vehicle creation works
2. **Unique registration numbers** - Add a timestamp: `ABC-${Date.now()}`
3. **Save responses** - Click "Save Response" to compare later
4. **Use Pre-request Script** - Auto-generate unique registration:
   ```javascript
   pm.collectionVariables.set('uniqueReg', 'VEH-' + Date.now().toString().slice(-6));
   ```
   Then use `{{uniqueReg}}` in registration field

4. **Bulk upload images** - Select multiple images at once in file picker
5. **Test different categories** - Try sedan, suv, luxury to see different scenarios

---

## 📸 Quick Image Upload Steps (Visual)

```
1. Open "Add Vehicle (with Images)" request
   ↓
2. Click "Body" tab
   ↓
3. Scroll to bottom of form-data fields
   ↓
4. Find "images" field with "File" type
   ↓
5. Click "Select Files" button on the right
   ↓
6. Choose 1-10 images from your computer
   ↓
7. Click "Send"
   ↓
8. Check response for "imagesUploaded" count
```

---

## 🎬 Video Tutorial (Steps)

**Can't find the file upload button?**

1. Make sure you're on the **"Body"** tab
2. Select **"form-data"** mode (should already be selected)
3. Look for rows with key **"images"** and type **"File"**
4. The file selector appears in the **VALUE** column
5. It says **"Select Files"** or shows **"No file selected"**

---

## 📋 Quick Checklist

Before clicking Send:

- [ ] Logged in as Service Provider
- [ ] Token is saved (check {{token}} variable)
- [ ] Using correct request (with/without images)
- [ ] Registration number is unique
- [ ] All required fields filled
- [ ] Images selected (if using form-data method)
- [ ] Images under 5MB each
- [ ] Ready to check response!

---

## 🚀 Ready to Test!

**Recommended First Test:**
1. Use **"Add Vehicle (JSON Only)"** 
2. Change `registrationNumber` to something unique (e.g., "TEST-001")
3. Click **Send**
4. Verify you get 201 Created response
5. Then try **"Add Vehicle (with Images)"** with actual photos!

**Need Help?**
- Check the console tab in Postman for detailed errors
- Verify server is running on http://localhost:6000
- Check network tab if request isn't sending

**Happy Testing! 🎉**

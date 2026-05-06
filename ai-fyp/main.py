from report import generate_report

before = "input/before.jpg"
after = "input/after.jpg"

# Detect
before_damages, _ = detect_damage(before)
after_damages, results = detect_damage(after)

# Save result image
results[0].save(filename="output/result.jpg")

# Generate PDF
generate_report(
    before,
    after,
    "output/result.jpg",
    after_damages,
    "output/report.pdf"
)

print("✅ Report generated!")

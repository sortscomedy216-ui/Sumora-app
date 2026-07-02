import re

with open("src/components/ProfileTab.tsx", "r") as f:
    content = f.read()

# Check for duplicate handleSaveUsername
idx1 = content.find("  const handleSaveUsername = async () => {")
idx2 = content.find("  const handleSaveUsername = async () => {", idx1 + 1)

if idx1 != -1 and idx2 != -1:
    print(f"Found duplicate handleSaveUsername at {idx1} and {idx2}")
    # The first one is the patched one. The second one is the original one that somehow got duplicated?
    # Wait, let's find the end of the second one.
    idx3 = content.find("  // ---- UI RENDER LOGIC ----", idx2)
    if idx3 != -1:
        new_content = content[:idx2] + content[idx3:]
        with open("src/components/ProfileTab.tsx", "w") as f:
            f.write(new_content)
        print("Second handleSaveUsername removed.")

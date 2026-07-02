import re

with open("src/components/ProfileTab.tsx", "r") as f:
    content = f.read()

# We have duplicated functions starting from:
# "  const handleDeleteUpload = async (uploadId: string) => {"
# all the way down to:
# "  const handleSaveUsername = async () => {"

# Let's find the first `const handleDeleteUpload = async (uploadId: string) => {`
idx1 = content.find("  const handleDeleteUpload = async (uploadId: string) => {")

# Find the second one:
idx2 = content.find("  const handleDeleteUpload = async (uploadId: string) => {", idx1 + 1)

if idx1 != -1 and idx2 != -1:
    # Delete from idx1 to idx2
    new_content = content[:idx1] + content[idx2:]
    with open("src/components/ProfileTab.tsx", "w") as f:
        f.write(new_content)
    print("Duplicates removed.")
else:
    print("Could not find duplicates.")

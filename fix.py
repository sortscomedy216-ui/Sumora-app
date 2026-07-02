import re
with open('src/components/AuthScreen.tsx', 'r') as f:
    lines = f.readlines()

new_lines = []
for line in lines:
    if '| Stack:' in line and '| Details:' in line:
        continue
    line = re.sub(r'\| Details: \$\{data\.details\}.*', '| Details: ${data.details}`;', line)
    line = re.sub(r'\| Stack: \$\{data\.stack\}.*', '| Stack: ${data.stack}`;', line)
    new_lines.append(line)

with open('src/components/AuthScreen.tsx', 'w') as f:
    f.writelines(new_lines)

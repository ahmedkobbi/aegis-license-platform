import os
parent = 'src/app/api/v1/admin/machines'
print('listing:', os.listdir(parent))
for entry in os.scandir(parent):
    print(f'  name={entry.name!r}  path={entry.path!r}  is_dir={entry.is_dir()}  exists={os.path.exists(entry.path)}')

# Now check explicit paths
test_old = os.path.join(parent, 'achineId]')
test_new = os.path.join(parent, '[machineId]')
print(f'old explicit: {test_old} -> exists={os.path.exists(test_old)}')
print(f'new explicit: {test_new} -> exists={os.path.exists(test_new)}')

# Use os.stat directly
try:
    s = os.stat(test_new)
    print('stat new:', s)
except Exception as e:
    print('stat new failed:', e)
try:
    s = os.stat(test_old)
    print('stat old:', s)
except Exception as e:
    print('stat old failed:', e)

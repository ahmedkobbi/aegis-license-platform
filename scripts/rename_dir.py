import os
old = 'src/app/api/v1/admin/machines/achineId]'
new = 'src/app/api/v1/admin/machines/[machineId]'
print('exists old:', os.path.exists(old))
print('exists new:', os.path.exists(new))
if os.path.exists(old) and not os.path.exists(new):
    os.rename(old, new)
    print('renamed')
print('listing:', os.listdir('src/app/api/v1/admin/machines/'))

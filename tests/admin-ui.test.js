const fs = require('fs');
const path = require('path');

describe('admin dashboard form fields', () => {
  test('includes location address and timezone fields, and bundle speed controls', () => {
    const html = fs.readFileSync(path.join(__dirname, '..', 'src', 'public', 'admin.html'), 'utf8');

    expect(html).toContain('name="address"');
    expect(html).toContain('name="timezone"');
    expect(html).toContain('name="downloadMbps"');
    expect(html).toContain('name="uploadMbps"');
  });

  test('includes user management controls for admin accounts', () => {
    const html = fs.readFileSync(path.join(__dirname, '..', 'src', 'public', 'admin.html'), 'utf8');

    expect(html).toContain('id="user-form"');
    expect(html).toContain('id="user-list"');
    expect(html).toContain('name="role"');
  });
});

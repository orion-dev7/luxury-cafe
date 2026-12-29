import { updateSettingsSchema } from '../validations/restaurant.schema';
import { createBranchSchema } from '../validations/branch.schema';

describe('restaurant settings schemas', () => {
  it('accepts blank optional email and website values from the settings form', () => {
    const parsed = updateSettingsSchema.safeParse({
      name: 'Luxury Café — Bole',
      email: '',
      websiteUrl: '',
      settings: {
        primaryColor: '#8c5e24',
        secondaryColor: '#7a2e2e',
        printProfile: {
          paperWidth: 80,
          showLogo: true,
          itemNameLanguage: 'en',
        },
      },
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.email).toBe('');
      expect(parsed.data.websiteUrl).toBe('');
    }
  });

  it('trims and accepts valid optional contact values', () => {
    const parsed = updateSettingsSchema.safeParse({
      email: '  hello@example.com  ',
      websiteUrl: '  https://example.com  ',
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.email).toBe('hello@example.com');
      expect(parsed.data.websiteUrl).toBe('https://example.com');
    }
  });

  it('rejects malformed non-empty email or website values', () => {
    expect(
      updateSettingsSchema.safeParse({ email: 'not-an-email' }).success
    ).toBe(false);
    expect(
      updateSettingsSchema.safeParse({ websiteUrl: 'not-a-url' }).success
    ).toBe(false);
    expect(
      updateSettingsSchema.safeParse({
        settings: { logoUrl: 'not a valid url' },
      }).success
    ).toBe(false);
  });

  it('accepts blank optional contact fields when creating a branch', () => {
    expect(
      createBranchSchema.safeParse({
        name: 'New Branch',
        email: '',
        websiteUrl: '',
      }).success
    ).toBe(true);
    expect(
      createBranchSchema.safeParse({ name: 'New Branch', email: 'bad' })
        .success
    ).toBe(false);
  });
});

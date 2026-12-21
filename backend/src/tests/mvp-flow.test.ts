import request from 'supertest';
import app from '../app';
import { connect, closeDatabase, clearDatabase } from './setup';
import User from '../models/User';
import Organization from '../models/Organization';
import Branch from '../models/Branch';

beforeAll(async () => await connect());
afterAll(async () => await closeDatabase());

describe('MVP Complete Vertical Flow', () => {
  let token: string;
  let branchId: string;
  let categoryId: string;
  let foodId: string;
  let promoId: string;

  beforeAll(async () => {
    // Seed organization + branch (new unified data model)
    const organization = await Organization.create({ name: 'Test Org' });
    const branch = await Branch.create({
      organizationId: organization._id,
      name: 'Test Branch',
    });
    branchId = branch._id.toString();

    // Seed admin (OWNER so it can scope to the branch)
    const user = new User({
      name: 'Admin',
      email: 'admin@test.com',
      passwordHash: 'password',
      organizationId: organization._id,
      role: 'OWNER',
    });
    await user.save();
  });

  it('1. Should login to get admin token', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@test.com', password: 'password' });

    expect(res.statusCode).toEqual(200);
    token = res.body.data.token;
  });

  it('2. Should create a category', async () => {
    const res = await request(app)
      .post('/api/admin/categories')
      .set('Authorization', `Bearer ${token}`)
      .set('x-branch-id', branchId)
      .send({ name: 'Burgers', displayOrder: 1, isActive: true });

    expect(res.statusCode).toEqual(201);
    expect(res.body.data.name).toEqual('Burgers');
    categoryId = res.body.data._id;
  });

  it('3. Should create a food item in the category', async () => {
    const res = await request(app)
      .post('/api/admin/foods')
      .set('Authorization', `Bearer ${token}`)
      .set('x-branch-id', branchId)
      .send({
        name: 'Cheese Burger',
        price: 9.99,
        categoryId,
        description: 'Delicious burger',
        isAvailable: true
      });

    expect(res.statusCode).toEqual(201);
    expect(res.body.data.name).toEqual('Cheese Burger');
    foodId = res.body.data._id;
  });

  it('4. Should create a promotion for the food item', async () => {
    const res = await request(app)
      .post('/api/admin/promotions')
      .set('Authorization', `Bearer ${token}`)
      .set('x-branch-id', branchId)
      .send({
        title: 'Burger Special',
        discountType: 'percentage',
        discountValue: 10,
        isActive: true,
        foodId
      });

    expect(res.statusCode).toEqual(201);
    expect(res.body.data.title).toEqual('Burger Special');
    promoId = res.body.data._id;
  });

  it('5. Should update branch settings', async () => {
    const res = await request(app)
      .patch('/api/admin/settings')
      .set('Authorization', `Bearer ${token}`)
      .set('x-branch-id', branchId)
      .send({
        name: 'My Burger Joint',
        settings: { primaryColor: '#FF0000', secondaryColor: '#0000FF' }
      });

    expect(res.statusCode).toEqual(200);
    expect(res.body.data.name).toEqual('My Burger Joint');
  });

  it('6. Should fetch complete public menu with correct structure', async () => {
    const res = await request(app).get(`/api/menu?branchId=${branchId}`);

    expect(res.statusCode).toEqual(200);
    
    // Check Restaurant Info
    expect(res.body.data.restaurant.name).toEqual('My Burger Joint');
    expect(res.body.data.restaurant.settings.primaryColor).toEqual('#FF0000');
    
    // Check Categories & Foods
    const categories = res.body.data.categories;
    expect(categories.length).toBe(1);
    expect(categories[0].name).toEqual('Burgers');
    expect(categories[0].foods.length).toBe(1);
    expect(categories[0].foods[0].name).toEqual('Cheese Burger');
  });

  it('7. Should track an analytics event', async () => {
    const res = await request(app)
      .post('/api/analytics/event')
      .send({ eventType: 'FOOD_VIEW', foodId, branchId });

    expect(res.statusCode).toEqual(201);
  });
  
  it('8. Should fetch analytics in admin dashboard', async () => {
    const res = await request(app)
      .get('/api/admin/analytics')
      .set('Authorization', `Bearer ${token}`);

    expect(res.statusCode).toEqual(200);
    expect(res.body.data.totalFoodViews).toBe(1);
    expect(res.body.data.mostViewedFoods.length).toBe(1);
    expect(res.body.data.mostViewedFoods[0].name).toEqual('Cheese Burger');
  });
});

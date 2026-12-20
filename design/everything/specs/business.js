// BUSINESS (new in the framework pass): "Other income-generating activities" is its own American
// Time Use Survey category, "Owning a business" is a MyMoney.gov life event, and more than a third
// of US workers do some freelance or gig work. Seymour's Income module logged side income but could
// not run a small business: clients, time, invoices, inventory for makers and resellers, licenses
// and quarterly taxes. The commons billing, inventory and legal groups already hold the tables.
// This is for one-person businesses and side gigs; it is not accounting software.
SEY.group({
  id: 'business', name: 'Business', icon: 'briefcase-business', pitch: 'Run a side gig or one-person business: clients and time, estimates and invoices, products and inventory if you make or resell, and the licenses, insurance and tax dates that keep you legal.',
  team: [
    { who: 'Small business advisor (SBA SBDC and SCORE mentor)', on: 'business', says: ['Separate business money from personal from day one; track every expense and mile; know your quarterly tax dates.', 'Most new businesses need a name registration, a state or local license, a sales tax permit if selling goods, and maybe insurance.'],
      changed: ['Operations lists registrations, licenses, permits and insurance with renewal dates by state; quarterly estimated tax dates tie into Finances > Taxes.'] },
    { who: 'Freelance bookkeeper (enrolled agent)', on: 'invoices', says: ['Invoice the day the work is done, with clear terms; follow up at 7 and 30 days late. Keep receipts for every business expense (Schedule C categories).'],
      changed: ['Invoices with terms, overdue follow-ups and payments; expenses tagged with Schedule C lines; a year-end summary for taxes.'] },
    { who: 'Freelancers Union organizer', on: 'clients', says: ['Get it in writing: scope, rate and payment terms. Several states and cities have freelance payment protection laws.'], changed: ['Clients carry rates and terms; Contracts in Legal hold the signed agreement.'] },
    { who: 'Etsy and eBay seller (maker and reseller)', on: 'inventory', says: ['Know your cost per item including fees and shipping; track where each item is listed and what sold.'], changed: ['Inventory: products with cost, stock, listings per marketplace, sales with fees and shipping, and true profit.'] },
    { who: 'Gig economy researcher (rideshare and delivery)', on: 'business', says: ['Gig workers lose most deductions by not logging miles; the IRS standard mileage rate usually beats actual costs.'], changed: ['Gig work uses Home > Vehicles mileage log with Business purpose; earnings import from 1099-K and app CSVs.'] },
    { who: 'Expert developers (Seymour team)', on: 'business', says: ['Commons billing (Clients, ServiceRates, BillableTime, BillableExpenses, Estimates, Invoices, InvoiceLines, InvoicePayments), inventory (InventoryItems, StockLevels) and collections (Marketplaces, Listings, ItemSales) cover it; new are BusinessRegistrations only.', 'Invoices are PDFs made on the device and sent from the person\'s own email; Seymour never processes payments (a Stripe or Square payment link can be pasted).'] },
  ],
  modules: [
    // ---------------------------------------------------------------------------------- Clients
    { id: 'clients', name: 'Clients and time', icon: 'users-round', pitch: 'Clients, rates and the hours you work for each, ready to invoice.',
      tabs: [
        { id: 'clients', name: 'Clients', table: 'Clients', from: 'commons', about: 'Each client with contact, payment terms and status.',
          cols: [['Name', 'text', 'Client', '', 'req list'], ['OrganizationID', 'ref:Organizations', 'Company', '', 'list auto=core.organizations'], ['PersonID', 'ref:People', 'Contact', '', 'list auto=core.people'], ['BillingEmail', 'email', 'Billing email', '', 'list'], ['PaymentTermsDays', 'int', 'Pay within (days)', '', 'list'], ['Status', 'pick:Active|Inactive', 'Status', '', 'list']],
          rows: [['Northside Dental (example)', 'Northside Dental', 'Dr. Amy Chen', 'office@example.com', '15', 'Active'], ['Grandview Bakery (example)', 'Grandview Bakery', 'Luis Romero', 'luis@example.com', '30', 'Active']] },
        { id: 'time', name: 'Time', table: 'BillableTime', from: 'commons', view: 'timeline', about: 'Hours worked per client with a timer; unbilled time rolls into the next invoice.',
          cols: [['ClientID', 'ref:Clients', 'Client', '', 'req list auto=clients'], ['WorkDate', 'date', 'Date', '', 'req list'], ['Hours', 'num', 'Hours', '', 'req list'], ['Description', 'text', 'Work', '', 'req list'], ['IsBillable', 'bool', 'Billable', '', 'list']],
          rows: [['Northside Dental (example)', '2026-12-13', '2.5', 'Set up new Wi-Fi and printer', 'Yes'], ['Grandview Bakery (example)', '2026-12-06', '1.0', 'Fixed point-of-sale network', 'Yes']] },
        { id: 'rates', name: 'Rates', table: 'ServiceRates', from: 'commons', about: 'Your hourly, flat and per-unit rates.',
          cols: [['Name', 'text', 'Service', '', 'req list'], ['RateType', 'pick:Hourly|Flat|Per Unit', 'Kind', '', 'list'], ['Amount', 'money', 'Rate', '', 'req list'], ['IsTaxable', 'bool', 'Sales tax', '', 'list']],
          rows: [['On-site IT support', 'Hourly', '65', 'No'], ['New computer setup', 'Flat', '120', 'No']] },
      ],
      tools: [
        { id: 'timer', name: 'Start a timer', status: 'works', about: 'One tap from Today; stops when you leave the client\'s place if you allow location.', uses: ['time'] },
        { id: 'rate', name: 'Set your rate', status: 'works', about: 'From local wages for the work (BLS), your costs, taxes and the hours you can really bill.', uses: ['rates', 'bls_oews'] },
      ],
      see: ['sba_sbdc', 'score', 'freelancers_union'],
      data: ['bls_oews'],
      links: [{ to: 'business.invoices', how: 'Time becomes invoice lines.' }, { to: 'legal.contracts', how: 'Signed agreements.' }, { to: 'core.organizations', how: 'Client companies.' }, { to: 'career.profile', how: 'Freelance work on your résumé.' }],
      premium: [], income: [] },
    // ---------------------------------------------------------------------------------- Invoices
    { id: 'invoices', name: 'Invoices', icon: 'receipt', pitch: 'Estimates, invoices, payments and business expenses, with overdue follow-ups and a year-end summary for Schedule C.',
      tabs: [
        { id: 'invoices', name: 'Invoices', table: 'Invoices', from: 'commons', view: 'board:Status', about: 'Each invoice from draft to paid.',
          cols: [['InvoiceNumber', 'text', 'Number', '', 'req list'], ['ClientID', 'ref:Clients', 'Client', '', 'req list auto=business.clients'], ['IssueDate', 'date', 'Issued', '', 'list'], ['DueDate', 'date', 'Due', '', 'list'], ['Total', 'money', 'Total', '', 'list'], ['Status', 'pick:Draft|Sent|Viewed|Partially Paid|Paid|Overdue|Void', 'Status', '', 'req list'], ['PaymentURL', 'url', 'Pay link', 'Optional Stripe, Square or PayPal link you create.', 'adv']],
          rows: [['2026-014', 'Northside Dental (example)', '2026-12-14', '2026-12-29', '162.50', 'Sent', ''], ['2026-013', 'Grandview Bakery (example)', '2026-12-07', '2027-01-06', '65.00', 'Paid', '']] },
        { id: 'estimates', name: 'Estimates', table: 'Estimates', from: 'commons', about: 'Quotes that become invoices when accepted.',
          cols: [['EstimateNumber', 'text', 'Number', '', 'req list'], ['ClientID', 'ref:Clients', 'Client', '', 'req list'], ['Total', 'money', 'Total', '', 'list'], ['ExpiresOn', 'date', 'Good until', '', 'list'], ['Status', 'pick:Draft|Sent|Accepted|Declined|Expired|Invoiced', 'Status', '', 'list']],
          rows: [['E-2026-05', 'Grandview Bakery (example)', '480', '2027-01-15', 'Sent']] },
        { id: 'payments', name: 'Payments', table: 'InvoicePayments', from: 'commons', about: 'Money received against invoices; links to the deposit in Banking.',
          cols: [['InvoiceID', 'ref:Invoices', 'Invoice', '', 'req list'], ['PaymentDate', 'date', 'Date', '', 'req list'], ['Amount', 'money', 'Amount', '', 'req list'], ['Method', 'pick:Cash|Check|Card|Bank Transfer|PayPal|Zelle|Venmo|Other', 'Method', '', 'list']],
          rows: [['2026-013', '2026-12-10', '65.00', 'Zelle']] },
        { id: 'expenses', name: 'Expenses', table: 'Transactions', from: 'commons', filter: 'Business', about: 'Business spending tagged by Schedule C line (supplies, software, mileage, phone, home office).',
          cols: [['PayeeName', 'text', 'Paid to', '', 'req list'], ['Amount', 'money', 'Amount', '', 'req list'], ['TransactionDate', 'date', 'Date', '', 'list'], ['ScheduleCLine', 'pick:Advertising|Car and truck|Contract labor|Insurance|Office|Supplies|Software|Phone and internet|Travel|Meals|Home office|Other', 'Schedule C line', '', 'list new'], ['ReceiptURL', 'file', 'Receipt', '', 'new']],
          rows: [['Cable tester', '34.99', '2026-11-29', 'Supplies', ''], ['Phone (business share 30 percent)', '9.00', '2026-12-01', 'Phone and internet', '']] },
      ],
      tools: [
        { id: 'make', name: 'Make an invoice', status: 'works', about: 'From unbilled time and expenses: a PDF made on the device, sent from your own email, with a follow-up reminder.', uses: ['invoices', 'business.clients.time'] },
        { id: 'year', name: 'Year-end summary', status: 'works', about: 'Income, expenses by Schedule C line, mileage and home office, ready for Taxes or a preparer.', uses: ['invoices', 'expenses', 'home.vehicles.trips', 'finances.taxes'] },
        { id: 'quarterly', name: 'Set aside for taxes', status: 'works', about: 'How much of each payment to save for self-employment and income tax, and the next quarterly due date.', uses: ['payments', 'finances.taxes', 'tax_tables'] },
      ],
      see: ['irs_self_employed', 'vita', 'sba_sbdc'],
      data: ['tax_tables', 'irs_mileage'],
      links: [{ to: 'finances.income', how: 'Business income in the household picture.' }, { to: 'finances.taxes', how: 'Schedule C and quarterly payments.' }, { to: 'finances.banking', how: 'Deposits and business account.' }],
      premium: ['Invoice reminders sent by email on your behalf (Premium, costs per email).'], income: [] },
    // ---------------------------------------------------------------------------------- Inventory
    { id: 'inventory', name: 'Inventory', icon: 'boxes', pitch: 'For makers and resellers: products, cost and stock, where each is listed, what sold, and true profit after fees and shipping.',
      tabs: [
        { id: 'items', name: 'Products', table: 'InventoryItems', from: 'commons', view: 'cards', about: 'What you make or resell, with cost, stock and reorder point.',
          cols: [['SKU', 'text', 'SKU', '', 'req list'], ['Name', 'text', 'Product', '', 'req list'], ['UnitCost', 'money', 'Cost each', 'Materials or what you paid.', 'list'], ['ReorderPoint', 'num', 'Reorder at', '', 'list'], ['IsActive', 'bool', 'Active', '', 'list']],
          rows: [['MUG-001', 'Hand-painted mug (example)', '6.40', '5', 'Yes']] },
        { id: 'sales', name: 'Sales', table: 'ItemSales', from: 'commons', view: 'timeline', about: 'Each sale with marketplace fees and shipping, so profit is real.',
          cols: [['CollectibleItemID', 'ref:CollectibleItems', 'Item', 'Resold items come from Hobbies > Collections.', 'list'], ['SaleDate', 'date', 'Sold', '', 'req list'], ['SalePrice', 'money', 'Price', '', 'req list'], ['MarketplaceFees', 'money', 'Fees', '', 'list'], ['ShippingCost', 'money', 'Shipping paid', '', 'list']],
          rows: [['Vintage board game (resold)', '2026-11-20', '38.00', '5.02', '8.90']] },
      ],
      tools: [
        { id: 'profit', name: 'True profit', status: 'works', about: 'Profit per item and per marketplace after fees, shipping and materials.', uses: ['items', 'sales'] },
        { id: 'sales-tax', name: 'Do I collect sales tax?', status: 'works', about: 'Marketplace facilitator rules (Etsy and eBay usually collect it for you) and your state\'s seller permit.', uses: ['sales'] },
      ],
      see: ['sba_sbdc', 'state_sales_tax'],
      data: ['upc_lookup'],
      links: [{ to: 'hobbies.collections', how: 'Items you sell from a collection.' }, { to: 'hobbies.crafts', how: 'What you make.' }, { to: 'finances.taxes', how: '1099-K from marketplaces.' }],
      premium: [], income: [] },
    // ---------------------------------------------------------------------------------- Operations
    { id: 'operations', name: 'Operations', icon: 'clipboard-check', pitch: 'Stay legal and covered: business name and registrations, licenses and permits, insurance, and every renewal and tax date.',
      tabs: [
        { id: 'registrations', name: 'Registrations', table: 'BusinessRegistrations', from: 'new', about: 'Business name (DBA or LLC), state registration, EIN (last four), sales tax permit and local license, with renewals.',
          cols: [['Name', 'text', 'Registration', '', 'req list'], ['Kind', 'pick:Trade name (DBA)|LLC|Corporation|EIN|Sales tax permit|Local business license|Professional license|Other', 'Kind', '', 'req list'], ['IssuerOrganizationID', 'ref:Organizations', 'With', 'Secretary of State, IRS, city…', 'list'], ['NumberLastFour', 'last4', 'Number (last 4)', '', 'list'], ['RenewalDate', 'date', 'Renews', '', 'list'], ['URL', 'url', 'Where to renew', '', '']],
          rows: [['Ellis Tech Help', 'Trade name (DBA)', 'Ohio Secretary of State', '8812', '2031-06-01', 'ohiosos.gov']] },
        { id: 'insurance', name: 'Insurance', table: 'InsurancePolicies', from: 'commons', filter: 'Business', about: 'General liability, professional liability and business use on your auto policy.',
          cols: [['Name', 'text', 'Policy', '', 'req list'], ['PolicyType', 'text', 'Kind', '', 'list'], ['Premium', 'money', 'Premium', '', 'list'], ['RenewalDate', 'date', 'Renews', '', 'list']],
          rows: [] },
        { id: 'dates', name: 'Dates', table: 'CalendarEvents', from: 'view', about: 'Every business date in one list: quarterly taxes, renewals, sales tax filings, 1099s to send.',
          cols: [['What', 'text', 'What', '', 'list'], ['Due', 'date', 'Due', '', 'list'], ['From', 'text', 'From', '', 'list']],
          rows: [['Q4 estimated tax', '2027-01-15', 'Finances > Taxes'], ['Send 1099-NEC to contractors', '2027-01-31', 'Invoices']] },
      ],
      tools: [
        { id: 'start', name: 'Start a business checklist', status: 'works', about: 'Steps for your state: structure, name, registration, EIN (free from the IRS, never pay a site), licenses, bank account, insurance, bookkeeping.', uses: ['registrations', 'sba_links'] },
        { id: 'grants', name: 'Grants and loans', status: 'works', about: 'SBA microloans, local grants and Grants.gov listings that fit (never pay for a "grant list").', uses: ['sba_links', 'grants_gov'] },
      ],
      see: ['sba_sbdc', 'score', 'irs_ein', 'sam_gov', 'uspto_tm'],
      data: ['sba_links', 'grants_gov', 'naics'],
      links: [{ to: 'legal.contracts', how: 'Leases, vendor and client agreements.' }, { to: 'finances.insurance', how: 'Business policies.' }, { to: 'finances.taxes', how: 'Estimated tax dates.' }, { to: 'core.calendar', how: 'Renewals.' }],
      premium: [], income: [] },
  ],
  rules: [
    { when: 'an invoice is 7 or 30 days past due', then: ['Suggest a friendly follow-up message (and a firmer one at 30 days).'], to: ['business.invoices'] },
    { when: 'a client payment arrives in Banking that matches an open invoice', then: ['Offer to mark it paid.'], to: ['business.invoices', 'finances.banking'] },
    { when: 'a quarterly estimated tax date is 14 days away', then: ['Show the amount set aside and how to pay (IRS Direct Pay).'], to: ['business.invoices', 'finances.taxes'] },
    { when: 'a registration or license renews within 60 days', then: ['Add a renewal task with the link.'], to: ['business.operations'] },
    { when: 'stock falls below the reorder point', then: ['Add to the shopping list.'], to: ['business.inventory', 'core.lists'] },
  ],
});

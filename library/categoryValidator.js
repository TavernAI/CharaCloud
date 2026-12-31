function categoryValidator(categories_string){
    let categories;
    try {
        if (categories_string !== undefined && categories_string !== null) {
            if (categories_string.toString().length > 0 && categories_string.toString().length < 256) {
                categories = categories_string.split(',').map(category => category.trim());
                categories.forEach(function (item, i) {
                    categories[i] = categories[i].trim();
                    categories[i] = categories[i].replace(/\s+/g, ' ');
                });
                const categoryRegex = /^[A-Za-z0-9_\- ]{1,32}$/;
                const invalidCategory = categories.filter(category => !categoryRegex.test(category.trim()));
                if (invalidCategory.length > 0) {
                    console.log(`Invalid categories: ${invalidCategory.join(", ")}`);
                    return false;
                    //return res.status(400).json({ message: `Invalid categories: ${invalidCategory.join(", ")}` });
                }
                if (Array.isArray(categories) && categories.length > 0 && categories.length <= 12) {
                    return categories;
                } else {
                    console.log(`Invalid request, 'categories' is not array`);
                    return false;
                }
            } else {
                //console.log(`Invalid request, 'categories_string' is not validated`);
                return false;
            }
        } else {
            //console.log(`Invalid request, 'categories_string' is not validated`);
            return false;
        }
    } catch (err) {
        console.log(err);
        return false;
        //return res.status(400).json({ message: 'Error: unique' });

    }
}

module.exports = categoryValidator;
var html_login = `
<div class="popup_user_sign" id="popup_user_register">
    <form id="register_form">
        <label for="username">Username:</label>
        <input type="text" id="register_form_username" name="username" pattern="[A-Za-z0-9_]{2,32}" required>
        <br>
        <label for="email">Email:</label>
        <input type="email" id="register_form_email" name="email">
        <br>
        <label for="password">Password:</label>
        <input type="password" id="register_form_password" name="password" minlength="8" maxlength="32" required>
        <br>
        <button type="submit">Register</button>
    </form>
</div>
<!-- User Login Form -->
<div class="popup_user_sign" id="popup_user_login">
    <form id="login_form">
        <label for="username">Username:</label>
        <input type="text" id="login_form_username" name="username" pattern="[A-Za-z0-9_]{2,32}" required>
        <br>
        <label for="password">Password:</label>
        <input type="password" id="login_form_password" name="password" minlength="8" maxlength="32" required>
        <br>
        <button type="submit">Login</button>
    </form>
</div>
`;
var html_header = `
<div class="user_button" id="signin_button">Sign in</div> / <div class="user_button" id="register_button">Register</div> / <div class="user_button" id="signout_button">Sign out</div> / 
`;
var html_booter = `


`;
$(document).ready(function () {
    $('#header').html(html_header);
    $('#login').html(html_login);
    pageBuilder(); // Add html on page
    pageLogin(); // Run login
});
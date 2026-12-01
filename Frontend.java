import java.awt.BorderLayout;
import java.awt.FlowLayout;
import java.util.List;
import javax.swing.*;
import javax.swing.table.DefaultTableModel;

public class Frontend extends JFrame {
    private final Backend backend = new Backend();
    private final DefaultTableModel tableModel;
    private final JTable contactTable;
    private final JTextField searchField;

    public Frontend() {
        setTitle("Contact Management System");
        setSize(750, 450);
        setDefaultCloseOperation(JFrame.EXIT_ON_CLOSE);
        setLocationRelativeTo(null);

        tableModel = new DefaultTableModel(new String[]{"Name", "Phone", "Email"}, 0) {
            @Override
            public boolean isCellEditable(int row, int column) { return false; }
        };
        contactTable = new JTable(tableModel);
        searchField = new JTextField(20);

        JButton addButton = new JButton("Add Contact");
        JButton deleteButton = new JButton("Delete Selected");
        JButton searchButton = new JButton("Search");
        JButton showAllButton = new JButton("Show All");

        JPanel topPanel = new JPanel(new FlowLayout(FlowLayout.LEFT));
        topPanel.add(new JLabel("Search name:"));
        topPanel.add(searchField);
        topPanel.add(searchButton);
        topPanel.add(showAllButton);

        JPanel bottomPanel = new JPanel();
        bottomPanel.add(addButton);
        bottomPanel.add(deleteButton);

        add(topPanel, BorderLayout.NORTH);
        add(new JScrollPane(contactTable), BorderLayout.CENTER);
        add(bottomPanel, BorderLayout.SOUTH);

        addButton.addActionListener(event -> addContact());
        deleteButton.addActionListener(event -> deleteSelectedContact());
        searchButton.addActionListener(event -> searchContacts());
        showAllButton.addActionListener(event -> refreshTable(backend.getContacts()));
        refreshTable(backend.getContacts());
    }

    private void addContact() {
        JTextField nameField = new JTextField();
        JTextField phoneField = new JTextField();
        JTextField emailField = new JTextField();
        Object[] fields = {"Name:", nameField, "Phone:", phoneField, "Email:", emailField};

        int result = JOptionPane.showConfirmDialog(this, fields, "Add Contact", JOptionPane.OK_CANCEL_OPTION);
        if (result == JOptionPane.OK_OPTION) {
            String name = nameField.getText().trim();
            String phone = phoneField.getText().trim();
            String email = emailField.getText().trim();
            if (name.isEmpty() || phone.isEmpty() || email.isEmpty()) {
                JOptionPane.showMessageDialog(this, "Please fill in all fields.");
                return;
            }
            backend.addContact(name, phone, email);
            refreshTable(backend.getContacts());
        }
    }

    private void deleteSelectedContact() {
        int selectedRow = contactTable.getSelectedRow();
        if (selectedRow == -1) {
            JOptionPane.showMessageDialog(this, "Select a contact first.");
            return;
        }
        backend.deleteContact(selectedRow);
        refreshTable(backend.getContacts());
    }

    private void searchContacts() {
        String searchText = searchField.getText().trim();
        if (searchText.isEmpty()) {
            refreshTable(backend.getContacts());
        } else {
            refreshTable(backend.searchContacts(searchText));
        }
    }

    private void refreshTable(List<Contact> contacts) {
        tableModel.setRowCount(0);
        for (Contact contact : contacts) {
            tableModel.addRow(new Object[]{contact.getName(), contact.getPhone(), contact.getEmail()});
        }
    }

    public static void main(String[] args) {
        SwingUtilities.invokeLater(() -> new Frontend().setVisible(true));
    }
}
